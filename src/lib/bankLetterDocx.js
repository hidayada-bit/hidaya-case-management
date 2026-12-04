// Bank letter as a real Word file (.docx) on the HDA letterhead.
//  - The letterhead (header + footer) comes from public/hda_letter_template.docx, so Word shows it exactly as HDA's own file.
//  - Every page has its signature place. On all pages except the last it is at the bottom of the page (in the footer);
//    on the LAST page it sits right under the table (total, "Yours sincerely", signatures) and the footer has no signature.
//  - Word cannot give the last page its own footer by itself, so the pages are laid out here: all heights are FIXED
//    (exact row height, exact line height, fixed bottom margin), so the number of rows per page is the same in Word and everywhere else.
//    Each page ends with a section break; the last section uses a footer without the signature.
const TIMES = 'Times New Roman'
const NO_PROOF = { value: 'zxx' } // "no language": stops Word's red spell-check lines under names

// ── page geometry (twips; 1440 = 1 inch) ──
const PAGE_H = 15840, TOP_MARGIN = 2160            // letterhead header lives in the top margin
const BOTTOM_MARGIN = 3672                         // 2.55 in: just bigger than the footer (signature + page no. + HDA footer, about 2.2 in), so the body area never changes
const BODY_H = PAGE_H - TOP_MARGIN - BOTTOM_MARGIN // 9720
const ROW = 340                                    // exact height of every table row (text is 260 + 60 padding, so it always fits)
const LINE = 280                                   // exact line height of the letter text
const BODY_LINE = 300                              // exact line height of the letter paragraph
const CONT_H = LINE + 120                          // "Request for Urgent Transfer (continued)" heading on later pages
const SIG_H = 520 + 30 + 2 * 260                   // signature block: room to sign + line + name + title
const CLOSING_H = 240 + LINE                       // "Yours sincerely," with space before
const SPARE = Math.round(1.5 * ROW)                // safety space on every page (other apps measure slightly taller)

const bodyOf = xml => {
  const a = xml.indexOf('<w:body>') + 8
  const b = xml.lastIndexOf('<w:sectPr')
  return xml.slice(a, b)
}

// Splits the rows over the pages. Every page except the last is filled; the last page keeps at least 3 rows with the total + signature.
function splitRows(rows, topH) {
  const rowsIn = h => Math.max(1, Math.floor((h - SPARE) / ROW))
  const capFull = first => rowsIn(BODY_H - (first ? topH : CONT_H) - ROW)                              // header row + rows
  const capLast = first => rowsIn(BODY_H - (first ? topH : CONT_H) - ROW - ROW - CLOSING_H - SIG_H)   // + total row + closing + signature
  const out = []
  let i = 0
  while (true) {
    const first = out.length === 0
    const rest = rows.length - i
    if (rest <= capLast(first)) { out.push(rows.slice(i)); break }
    const take = Math.max(1, Math.min(capFull(first), rest - 3))
    out.push(rows.slice(i, i + take)); i += take
  }
  return out
}

// letter: buildLetter() result · rows: [[no, name, account, amount, remark], ...] · totalText: e.g. "344,000"
export async function buildBankLetterDocx(templateBuffer, { letter, rows, totalText, para, sum }) {
  const D = await import('docx')
  const { default: JSZip } = await import('jszip')
  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, ShadingType, BorderStyle, VerticalAlign, HeightRule, LineRuleType, PageNumber } = D

  const run = (text, o = {}) => new TextRun({ text, font: TIMES, size: o.size || 23, bold: o.bold, underline: o.underline ? {} : undefined, color: o.color, language: o.proof ? undefined : NO_PROOF })
  const para_ = (children, o = {}) => new Paragraph({ alignment: o.align, spacing: { before: o.before || 0, after: o.after ?? 0, line: o.line || LINE, lineRule: LineRuleType.EXACT }, keepNext: o.keepNext, children })

  // ── letter top (fixed line heights, so its height is known) ──
  const paraLines = Math.ceil(para.length / 80) // 80 characters per line is a safe under-estimate for 11.5 pt Times on 6.5 in
  const top = [
    para_([run('Date: '), run(letter.date, { underline: true })], { align: AlignmentType.RIGHT }),
    para_([run('Ref No: '), run(letter.ref || '', { underline: true })], { align: AlignmentType.RIGHT, after: 200 }),
    ...letter.toLines.map((l, i) => para_([run(i === 0 ? 'To: ' + l : '        ' + l, { bold: false })], { after: i === letter.toLines.length - 1 ? 200 : 0 })),
    para_([run('Subject: ', { bold: true }), run(letter.subject, { underline: true })], { align: AlignmentType.CENTER, after: 200 }),
    new Paragraph({
      alignment: AlignmentType.JUSTIFIED, spacing: { after: 220, line: BODY_LINE, lineRule: LineRuleType.EXACT },
      children: para.split(sum).flatMap((part, i, arr) => i < arr.length - 1 ? [run(part, { proof: true }), run(sum, { bold: true, proof: true })] : [run(part, { proof: true })]),
    }),
  ]
  const topH = 2 * LINE + 200 + letter.toLines.length * LINE + 200 + LINE + 200 + paraLines * BODY_LINE + 220

  // ── table ──
  const W = [650, 3500, 2250, 1700, 1260] // = 9360 twips = 6.5 in
  const line = { style: BorderStyle.SINGLE, size: 4, color: '000000' }
  const borders = { top: line, bottom: line, left: line, right: line }
  const cell = (text, j, o = {}) => new TableCell({
    borders, width: { size: W[j], type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER,
    shading: o.head ? { type: ShadingType.CLEAR, fill: '1E7D22', color: 'auto' } : undefined,
    margins: { top: 30, bottom: 30, left: 90, right: 90 }, // cell text is shorter than the row (260 + 60 < 380), so no app can stretch a row
    children: [new Paragraph({ alignment: j === 3 ? AlignmentType.RIGHT : (o.head && j === 0 ? AlignmentType.CENTER : AlignmentType.LEFT), spacing: { before: 0, after: 0, line: 260, lineRule: LineRuleType.EXACT }, children: [run(String(text ?? ''), { bold: o.head || o.bold, color: o.head ? 'FFFFFF' : undefined, size: o.head ? 21 : 22 })] })],
  })
  const heads = ['No.', "Parent's/Guardian's Name", 'Account No', 'Amount in birr', 'Remark']
  const exact = { value: ROW, rule: HeightRule.EXACT }
  const makeTable = (chunk, withTotal) => new Table({
    width: { size: 9360, type: WidthType.DXA }, columnWidths: W,
    rows: [
      new TableRow({ tableHeader: true, cantSplit: true, height: exact, children: heads.map((h, j) => cell(h, j, { head: true })) }),
      ...chunk.map(r => new TableRow({ cantSplit: true, height: exact, children: r.map((v, j) => cell(v, j)) })),
      ...(withTotal ? [new TableRow({ cantSplit: true, height: exact, children: ['', 'Total', '', totalText, ''].map((v, j) => cell(v, j, { bold: true })) })] : []),
    ],
  })
  const closing = [para_([run(letter.regards, { proof: true })], { before: 240, keepNext: true })]

  // ── signature place ──
  const sigs = letter.signatories
  const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
  const noB = { top: none, bottom: none, left: none, right: none }
  const SW = 3000, GAP = sigs.length > 1 ? Math.floor((9360 - sigs.length * SW) / (sigs.length - 1)) : 0
  const colsW = sigs.flatMap((_, i) => (i ? [GAP, SW] : [SW]))
  const sigCells = (fn) => sigs.flatMap((s, i) => (i ? [new TableCell({ borders: noB, width: { size: GAP, type: WidthType.DXA }, children: [new Paragraph('')] })] : []).concat(fn(s)))
  const sp = { after: 0, line: 260, lineRule: LineRuleType.EXACT }
  const makeSigTable = () => new Table({
    width: { size: sigs.length > 1 ? 9360 : SW, type: WidthType.DXA }, columnWidths: colsW,
    borders: { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none },
    rows: [
      new TableRow({ cantSplit: true, height: { value: 520, rule: HeightRule.EXACT }, children: sigCells(() => new TableCell({ borders: noB, width: { size: SW, type: WidthType.DXA }, children: [new Paragraph({ keepNext: true, children: [] })] })) }),
      new TableRow({ cantSplit: true, children: sigCells(s => new TableCell({
        borders: { ...noB, top: { style: BorderStyle.SINGLE, size: 6, color: '000000' } }, width: { size: SW, type: WidthType.DXA }, margins: { top: 30, bottom: 0, left: 0, right: 100 },
        children: [
          new Paragraph({ spacing: sp, children: [run(s.name, { bold: true, size: 21 })] }),
          new Paragraph({ spacing: sp, children: [run(s.title, { size: 21 })] }),
        ],
      })) }),
    ],
  })
  const pageNo = new Paragraph({
    alignment: AlignmentType.RIGHT, spacing: { before: 40, after: 60 },
    children: [new TextRun({ children: ['Page ', PageNumber.CURRENT], font: TIMES, size: 16, color: '777777', language: NO_PROOF })],
  })

  // Generate body / footer fragments with the docx library, then move them into HDA's template.
  const gen = async children => {
    const blob = await Packer.toBlob(new Document({ sections: [{ children }] })) // toBlob works in the browser (toBuffer does not)
    const z = await JSZip.loadAsync(await blob.arrayBuffer())
    return bodyOf(await z.file('word/document.xml').async('string'))
  }

  // ── pages ──
  const chunks = splitRows(rows, topH)
  const last = chunks.length - 1
  const contHead = () => para_([run(`${letter.subject} (continued)`, { bold: true, underline: true })], { after: 120 })
  const brk = '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/><w:szCs w:val="2"/></w:rPr><w:sectPr>SECT</w:sectPr></w:pPr></w:p>'

  const tz = await JSZip.loadAsync(templateBuffer)
  let doc = await tz.file('word/document.xml').async('string')
  const sect = doc.slice(doc.lastIndexOf('<w:sectPr'), doc.lastIndexOf('</w:sectPr>') + 11)
  const innerOrig = sect.replace(/^<w:sectPr[^>]*>/, '').replace(/<\/w:sectPr>$/, '')
  const inner = innerOrig.replace(/w:bottom="\d+"/, `w:bottom="${BOTTOM_MARGIN}"`)  // fixed body area on every page
  const FOOT2 = 'rIdHdaFooterLast'
  const innerLast = inner.replace(/(<w:footerReference [^>]*r:id=")[^"]+(")/, `$1${FOOT2}$2`)

  let bodyXml = ''
  for (let i = 0; i <= last; i++) {
    const isLast = i === last
    const kids = [...(i === 0 ? top : [contHead()]), makeTable(chunks[i], isLast), ...(isLast ? [...closing, makeSigTable()] : [])]
    bodyXml += await gen(kids)
    if (!isLast) bodyXml += brk.replace('SECT', inner)
  }
  const footSigXml = await gen([makeSigTable(), pageNo]) // pages before the last: signature place, then page number
  const footLastXml = await gen([pageNo])                // last page: page number only (the signature is under the table)

  const a2 = doc.indexOf('<w:body>') + 8, b2 = doc.lastIndexOf('<w:sectPr')
  doc = doc.slice(0, a2) + bodyXml + doc.slice(b2).replace(innerOrig, innerLast)
  tz.file('word/document.xml', doc)

  const orig = await tz.file('word/footer1.xml').async('string')
  const withAt = (xml, frag) => { const p0 = xml.indexOf('<w:p '); return xml.slice(0, p0) + frag + xml.slice(p0) }
  tz.file('word/footer1.xml', withAt(orig, footSigXml))
  tz.file('word/footer_last.xml', withAt(orig, footLastXml))
  let rels = await tz.file('word/_rels/document.xml.rels').async('string')
  const f1 = rels.match(/<Relationship [^>]*Target="footer1\.xml"[^>]*\/>/)[0]
  rels = rels.replace('</Relationships>', f1.replace(/Id="[^"]+"/, `Id="${FOOT2}"`).replace('footer1.xml', 'footer_last.xml') + '</Relationships>')
  tz.file('word/_rels/document.xml.rels', rels)
  let ct = await tz.file('[Content_Types].xml').async('string')
  ct = ct.replace('</Types>', '<Override PartName="/word/footer_last.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>')
  tz.file('[Content_Types].xml', ct)
  return tz.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
}
