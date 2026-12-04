// "Unpaid payment" notice letter to ONE beneficiary, as a Word file on the HDA letterhead
// (header + footer come from public/hda_letter_template.docx, exactly like the bank letter).
const TIMES = 'Times New Roman'
const NO_PROOF = { value: 'zxx' }
const BOTTOM_MARGIN = 3672 // keeps the body clear of the tall letterhead footer (same value as the bank letter)

const bodyOf = xml => xml.slice(xml.indexOf('<w:body>') + 8, xml.lastIndexOf('<w:sectPr'))

// letter: { date, ref, toName, toLines[], subject, salutation, paragraphs[], closing, regards, signatories[] }
export async function buildUnpaidLetterDocx(templateBuffer, letter) {
  const D = await import('docx')
  const { default: JSZip } = await import('jszip')
  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, BorderStyle, HeightRule, LineRuleType } = D

  const run = (text, o = {}) => new TextRun({ text, font: TIMES, size: o.size || 23, bold: o.bold, underline: o.underline ? {} : undefined, language: o.proof ? undefined : NO_PROOF })
  const p = (children, o = {}) => new Paragraph({ alignment: o.align, keepNext: o.keepNext, spacing: { before: o.before || 0, after: o.after ?? 0, line: o.line || 300, lineRule: LineRuleType.AUTO }, children })

  const body = [
    p([run('Date: '), run(letter.date, { underline: true })], { align: AlignmentType.RIGHT, line: 276 }),
    p([run('Ref No: '), run(letter.ref || '', { underline: true })], { align: AlignmentType.RIGHT, after: 240, line: 276 }),
    ...letter.toLines.map((l, i) => p([run(i === 0 ? 'To: ' + l : '        ' + l, { bold: i === 0, proof: true })], { after: i === letter.toLines.length - 1 ? 240 : 0, line: 276 })),
    p([run('Subject: ', { bold: true }), run(letter.subject, { underline: true, proof: true })], { align: AlignmentType.CENTER, after: 240, line: 276 }),
    p([run(letter.salutation, { proof: true })], { after: 160 }),
    ...letter.paragraphs.map(t => p([run(t, { proof: true })], { align: AlignmentType.JUSTIFIED, after: 180 })),
    p([run(letter.closing, { proof: true })], { before: 60, after: 0 }),
    p([run(letter.regards, { proof: true })], { before: 240, keepNext: true }),
  ]

  const sigs = letter.signatories || []
  const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
  const noB = { top: none, bottom: none, left: none, right: none }
  const SW = 3000, GAP = sigs.length > 1 ? Math.floor((9360 - sigs.length * SW) / (sigs.length - 1)) : 0
  const colsW = sigs.flatMap((_, i) => (i ? [GAP, SW] : [SW]))
  const sp = { after: 0, line: 260, lineRule: LineRuleType.EXACT }
  const gapCell = () => new TableCell({ borders: noB, width: { size: GAP, type: WidthType.DXA }, children: [new Paragraph('')] })
  const sigCells = fn => sigs.flatMap((s, i) => (i ? [gapCell()] : []).concat(fn(s)))
  const sigTable = sigs.length ? new Table({
    width: { size: sigs.length > 1 ? 9360 : SW, type: WidthType.DXA }, columnWidths: colsW,
    borders: { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none },
    rows: [
      new TableRow({ cantSplit: true, height: { value: 700, rule: HeightRule.EXACT }, children: sigCells(() => new TableCell({ borders: noB, width: { size: SW, type: WidthType.DXA }, children: [new Paragraph({ keepNext: true, children: [] })] })) }),
      new TableRow({ cantSplit: true, children: sigCells(s => new TableCell({
        borders: { ...noB, top: { style: BorderStyle.SINGLE, size: 6, color: '000000' } }, width: { size: SW, type: WidthType.DXA }, margins: { top: 30, bottom: 0, left: 0, right: 100 },
        children: [
          new Paragraph({ spacing: sp, children: [run(s.name, { bold: true, size: 21 })] }),
          new Paragraph({ spacing: sp, children: [run(s.title, { size: 21 })] }),
        ],
      })) }),
    ],
  }) : null

  const blob = await Packer.toBlob(new Document({ sections: [{ children: sigTable ? [...body, sigTable] : body }] }))
  const gz = await JSZip.loadAsync(await blob.arrayBuffer())
  const bodyXml = bodyOf(await gz.file('word/document.xml').async('string'))

  const tz = await JSZip.loadAsync(templateBuffer)
  let doc = await tz.file('word/document.xml').async('string')
  const a = doc.indexOf('<w:body>') + 8, b = doc.lastIndexOf('<w:sectPr')
  const tail = doc.slice(b).replace(/w:bottom="\d+"/, `w:bottom="${BOTTOM_MARGIN}"`)
  tz.file('word/document.xml', doc.slice(0, a) + bodyXml + tail)
  return tz.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
}
