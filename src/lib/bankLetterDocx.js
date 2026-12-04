// Bank letter as a real Word file (.docx) on the HDA letterhead.
//  - The letterhead (header + footer) comes from public/hda_letter_template.docx, so Word shows it exactly as HDA's own file.
//  - The table is one continuous table: it fills each page completely, its green header row repeats on every new page and no row splits across pages.
//  - The signature place comes ONCE, right under the table (total, "Yours sincerely", signatures), on the last page. The last rows stay
//    together with it, so the signature never sits alone on a page. Each page only carries the page number in the footer.
const TIMES = 'Times New Roman'
const NO_PROOF = { value: 'zxx' } // "no language": stops Word's red spell-check lines under names

const bodyOf = xml => {
  const a = xml.indexOf('<w:body>') + 8
  const b = xml.lastIndexOf('<w:sectPr')
  return xml.slice(a, b)
}


// letter: buildLetter() result · rows: [[no, name, account, amount, remark], ...] · totalText: e.g. "344,000"
export async function buildBankLetterDocx(templateBuffer, { letter, rows, totalText, para, sum }) {
  const D = await import('docx')
  const { default: JSZip } = await import('jszip')
  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, ShadingType, BorderStyle, VerticalAlign, HeightRule, PageNumber } = D

  const run = (text, o = {}) => new TextRun({ text, font: TIMES, size: o.size || 23, bold: o.bold, underline: o.underline ? {} : undefined, color: o.color, language: o.proof ? undefined : NO_PROOF })
  const para_ = (children, o = {}) => new Paragraph({ alignment: o.align, spacing: { before: o.before || 0, after: o.after ?? 100, line: o.line }, keepNext: o.keepNext, children })

  // ── letter top ──
  const top = [
    para_([run('Date: '), run(letter.date, { underline: true })], { align: AlignmentType.RIGHT, after: 0 }),
    para_([run('Ref No: '), run(letter.ref || '', { underline: true })], { align: AlignmentType.RIGHT, after: 200 }),
    ...letter.toLines.map((l, i) => para_([run(i === 0 ? 'To: ' + l : '        ' + l, { bold: false })], { after: i === letter.toLines.length - 1 ? 200 : 0 })),
    para_([run('Subject: ', { bold: true }), run(letter.subject, { underline: true })], { align: AlignmentType.CENTER, after: 200 }),
    new Paragraph({
      alignment: AlignmentType.JUSTIFIED, spacing: { after: 220, line: 300 },
      children: para.split(sum).flatMap((part, i, arr) => i < arr.length - 1 ? [run(part, { proof: true }), run(sum, { bold: true, proof: true })] : [run(part, { proof: true })]),
    }),
  ]

  // ── table ──
  const W = [650, 3500, 2250, 1700, 1260] // = 9360 twips = 6.5 in
  const line = { style: BorderStyle.SINGLE, size: 4, color: '000000' }
  const borders = { top: line, bottom: line, left: line, right: line }
  const cell = (text, j, o = {}) => new TableCell({
    borders, width: { size: W[j], type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER,
    shading: o.head ? { type: ShadingType.CLEAR, fill: '1E7D22', color: 'auto' } : undefined,
    margins: { top: 50, bottom: 50, left: 90, right: 90 },
    children: [new Paragraph({ keepNext: o.keep, alignment: j === 3 ? AlignmentType.RIGHT : (o.head && j === 0 ? AlignmentType.CENTER : AlignmentType.LEFT), spacing: { after: 0 }, children: [run(String(text ?? ''), { bold: o.head || o.bold, color: o.head ? 'FFFFFF' : undefined, size: o.head ? 21 : 22 })] })],
  })
  const heads = ['No.', "Parent's/Guardian's Name", 'Account No', 'Amount in birr', 'Remark']
  const KEEP = 3 // last rows that must stay on the same page as the total and the signature
  const table = new Table({
    width: { size: 9360, type: WidthType.DXA }, columnWidths: W,
    rows: [
      new TableRow({ tableHeader: true, cantSplit: true, children: heads.map((h, j) => cell(h, j, { head: true, keep: true })) }),
      ...rows.map((r, i) => new TableRow({ cantSplit: true, height: { value: 380, rule: HeightRule.ATLEAST }, children: r.map((v, j) => cell(v, j, { keep: i >= rows.length - KEEP })) })),
      new TableRow({ cantSplit: true, children: ['', 'Total', '', totalText, ''].map((v, j) => cell(v, j, { bold: true, keep: true })) }),
    ],
  })
  const closing = [
    para_([run(letter.regards, { proof: true })], { before: 240, after: 0, keepNext: true }),
  ]

  // ── signature place (goes into the page footer, i.e. the bottom of every page) ──
  const sigs = letter.signatories
  const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
  const noB = { top: none, bottom: none, left: none, right: none }
  const SW = 3000, GAP = sigs.length > 1 ? Math.floor((9360 - sigs.length * SW) / (sigs.length - 1)) : 0
  const colsW = sigs.flatMap((_, i) => (i ? [GAP, SW] : [SW]))
  const sigCells = (fn) => sigs.flatMap((s, i) => (i ? [new TableCell({ borders: noB, width: { size: GAP, type: WidthType.DXA }, children: [new Paragraph('')] })] : []).concat(fn(s)))
  const sigTable = new Table({
    width: { size: sigs.length > 1 ? 9360 : SW, type: WidthType.DXA }, columnWidths: colsW,
    borders: { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none },
    rows: [
      new TableRow({ cantSplit: true, height: { value: 620, rule: HeightRule.EXACT }, children: sigCells(() => new TableCell({ borders: noB, width: { size: SW, type: WidthType.DXA }, children: [new Paragraph({ keepNext: true, children: [] })] })) }),
      new TableRow({ cantSplit: true, children: sigCells(s => new TableCell({
        borders: { ...noB, top: { style: BorderStyle.SINGLE, size: 6, color: '000000' } }, width: { size: SW, type: WidthType.DXA }, margins: { top: 30, bottom: 0, left: 0, right: 100 },
        children: [
          new Paragraph({ spacing: { after: 0 }, children: [run(s.name, { bold: true, size: 21 })] }),
          new Paragraph({ spacing: { after: 0 }, children: [run(s.title, { size: 21 })] }),
        ],
      })) }),
    ],
  })
  const pageNo = new Paragraph({
    alignment: AlignmentType.RIGHT, spacing: { before: 40, after: 60 },
    children: [new TextRun({ children: ['Page ', PageNumber.CURRENT], font: TIMES, size: 16, color: '777777', language: NO_PROOF })],
  })

  // Generate the body and the footer fragment with the docx library, then move them into HDA's template.
  const gen = async children => {
    const blob = await Packer.toBlob(new Document({ sections: [{ children }] })) // toBlob works in the browser (toBuffer does not)
    const z = await JSZip.loadAsync(await blob.arrayBuffer())
    return bodyOf(await z.file('word/document.xml').async('string'))
  }
  // ── assemble ──
  // The letter (top, table, closing, signature) is one flowing body, so every page is filled before the next starts.
  const bodyXml = await gen([...top, table, ...closing, sigTable])
  const footXml = await gen([pageNo]) // footer: page number only; HDA's own footer lines stay below it

  const tz = await JSZip.loadAsync(templateBuffer)
  // body: replace the template's empty paragraph(s) but keep its page setup (letter size, margins, header/footer links)
  let doc = await tz.file('word/document.xml').async('string')
  const a = doc.indexOf('<w:body>') + 8, b = doc.lastIndexOf('<w:sectPr')
  doc = doc.slice(0, a) + bodyXml + doc.slice(b)
  tz.file('word/document.xml', doc)
  let ftr = await tz.file('word/footer1.xml').async('string')
  const p0 = ftr.indexOf('<w:p ')
  ftr = ftr.slice(0, p0) + footXml + ftr.slice(p0)
  tz.file('word/footer1.xml', ftr)
  return tz.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
}
