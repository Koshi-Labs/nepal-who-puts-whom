import Foundation
import CoreGraphics
import CoreText

// For the Nepali constitution, whose PDF copies out as scrambled letters (used by nepali_pdf.py):
//   swift pdf_glyphs.swift read file.pdf dir          writes dir/glyphs.json and the embedded fonts
//   swift pdf_glyphs.swift shape font.ttf texts.json  prints the glyph numbers each string is drawn with

// Every piece of text on every page: its position, its font and the codes drawn (glyph numbers for Type0 fonts).
final class State {
  var fonts: [String: [String: String]] = [:]
  var font = ""
  var ctm = CGAffineTransform.identity
  var stack: [(CGAffineTransform, String)] = []
  var line = CGAffineTransform.identity
  var leading: CGFloat = 0
  var runs: [[Any]] = []
  var dir = ""
  var pen = CGAffineTransform.identity
  var size: CGFloat = 0
  var spacing: CGFloat = 0
  var faces: [String: CGFont] = [:]
}

func state(_ p: UnsafeMutableRawPointer?) -> State { Unmanaged<State>.fromOpaque(p!).takeUnretainedValue() }
func number(_ s: CGPDFScannerRef) -> CGFloat { var v: CGPDFReal = 0; CGPDFScannerPopNumber(s, &v); return v }
func matrix(_ s: CGPDFScannerRef) -> CGAffineTransform {
  let f = number(s), e = number(s), d = number(s), c = number(s), b = number(s), a = number(s)
  return CGAffineTransform(a: a, b: b, c: c, d: d, tx: e, ty: f)
}
func name(_ d: CGPDFDictionaryRef, _ key: String) -> String {
  var p: UnsafePointer<Int8>? = nil
  return CGPDFDictionaryGetName(d, key, &p) ? String(cString: p!) : ""
}
func advance(_ st: State, _ by: CGFloat) { st.pen = CGAffineTransform(translationX: by, y: 0).concatenating(st.pen) }
func move(_ st: State, _ x: CGFloat, _ y: CGFloat) { st.line = CGAffineTransform(translationX: x, y: y).concatenating(st.line); st.pen = st.line }

func show(_ st: State, _ str: CGPDFStringRef) {
  guard let info = st.fonts[st.font], let bytes = CGPDFStringGetBytePtr(str) else { return }
  let n = CGPDFStringGetLength(str)
  var codes: [Int] = []
  if info["type"] == "Type0" { for i in stride(from: 0, to: n - 1, by: 2) { codes.append(Int(bytes[i]) << 8 | Int(bytes[i + 1])) } }
  else { for i in 0..<n { codes.append(Int(bytes[i])) } }
  // Where each glyph lands, from the widths in the font: a space that takes no room is an invisible joiner.
  var xs: [Double] = []
  let at = st.pen.concatenating(st.ctm)
  let face = st.faces[st.font]
  for code in codes {
    xs.append(Double(st.pen.concatenating(st.ctm).tx))
    var glyph = CGGlyph(truncatingIfNeeded: code), units: Int32 = 0
    var width: CGFloat = 0.25
    if let f = face, info["type"] == "Type0", f.getGlyphAdvances(glyphs: &glyph, count: 1, advances: &units) { width = CGFloat(units) / CGFloat(f.unitsPerEm) }
    advance(st, width * st.size + st.spacing)
  }
  st.runs.append([Double(at.tx), Double(at.ty), st.font, codes, xs, Double(st.size * st.pen.a)])
}

func read(_ pdf: String, _ dir: String) {
  let doc = CGPDFDocument(URL(fileURLWithPath: pdf) as CFURL)!
  let st = State()
  st.dir = dir
  let table = CGPDFOperatorTableCreate()!
  CGPDFOperatorTableSetCallback(table, "q") { _, p in let t = state(p); t.stack.append((t.ctm, t.font)) } // the font is part of the saved state
  CGPDFOperatorTableSetCallback(table, "Q") { _, p in let t = state(p); if let (m, f) = t.stack.popLast() { t.ctm = m; t.font = f } }
  CGPDFOperatorTableSetCallback(table, "cm") { s, p in let t = state(p); t.ctm = matrix(s).concatenating(t.ctm) }
  CGPDFOperatorTableSetCallback(table, "BT") { _, p in let t = state(p); t.line = .identity; t.pen = .identity }
  CGPDFOperatorTableSetCallback(table, "Tc") { s, p in state(p).spacing = number(s) }
  CGPDFOperatorTableSetCallback(table, "Tm") { s, p in let t = state(p); t.line = matrix(s); t.pen = t.line }
  CGPDFOperatorTableSetCallback(table, "TL") { s, p in state(p).leading = number(s) }
  CGPDFOperatorTableSetCallback(table, "Td") { s, p in let y = number(s), x = number(s); move(state(p), x, y) }
  CGPDFOperatorTableSetCallback(table, "TD") { s, p in let t = state(p); let y = number(s), x = number(s); t.leading = -y; move(t, x, y) }
  CGPDFOperatorTableSetCallback(table, "T*") { _, p in let t = state(p); move(t, 0, -t.leading) }
  CGPDFOperatorTableSetCallback(table, "Tf") { s, p in
    let t = state(p)
    t.size = number(s)
    var n: UnsafePointer<Int8>? = nil
    guard CGPDFScannerPopName(s, &n), let obj = CGPDFContentStreamGetResource(CGPDFScannerGetContentStream(s), "Font", n!) else { return }
    var d: CGPDFDictionaryRef? = nil
    guard CGPDFObjectGetValue(obj, .dictionary, &d), let font = d else { return }
    let base = name(font, "BaseFont"), type = name(font, "Subtype")
    let id = "\(type):\(base)"
    t.font = id
    if t.fonts[id] != nil { return }
    t.fonts[id] = ["base": base, "type": type]
    var desc = font
    var kids: CGPDFArrayRef? = nil
    if CGPDFDictionaryGetArray(font, "DescendantFonts", &kids) { var k: CGPDFDictionaryRef? = nil; if CGPDFArrayGetDictionary(kids!, 0, &k) { desc = k! } }
    var fd: CGPDFDictionaryRef? = nil
    var file: CGPDFStreamRef? = nil
    if CGPDFDictionaryGetDictionary(desc, "FontDescriptor", &fd), CGPDFDictionaryGetStream(fd!, "FontFile2", &file) {
      var format = CGPDFDataFormat.raw
      if let data = CGPDFStreamCopyData(file!, &format) {
        let path = "\(t.dir)/font\(t.fonts.count).ttf"
        try! (data as Data).write(to: URL(fileURLWithPath: path))
        t.fonts[id]!["file"] = path
        if let provider = CGDataProvider(data: data), let face = CGFont(provider) { t.faces[id] = face }
      }
    }
  }
  CGPDFOperatorTableSetCallback(table, "Tj") { s, p in var str: CGPDFStringRef? = nil; if CGPDFScannerPopString(s, &str) { show(state(p), str!) } }
  CGPDFOperatorTableSetCallback(table, "TJ") { s, p in
    var a: CGPDFArrayRef? = nil
    guard CGPDFScannerPopArray(s, &a) else { return }
    let t = state(p)
    for i in 0..<CGPDFArrayGetCount(a!) {
      var str: CGPDFStringRef? = nil
      var back: CGPDFReal = 0
      if CGPDFArrayGetString(a!, i, &str) { show(t, str!) }
      else if CGPDFArrayGetNumber(a!, i, &back) { advance(t, -back / 1000 * t.size) }
    }
  }

  var pages: [[[Any]]] = []
  for i in 1...doc.numberOfPages {
    st.runs = []; st.ctm = .identity; st.stack = []; st.font = ""
    let content = CGPDFContentStreamCreateWithPage(doc.page(at: i)!)
    let scanner = CGPDFScannerCreate(content, table, Unmanaged.passUnretained(st).toOpaque())
    CGPDFScannerScan(scanner)
    pages.append(st.runs)
  }
  let out = try! JSONSerialization.data(withJSONObject: ["fonts": st.fonts, "pages": pages])
  try! out.write(to: URL(fileURLWithPath: "\(dir)/glyphs.json"))
}

// Shapes each line with the PDF's own font, to check the recovered text against the page.
func shape(_ fontPath: String, _ textsPath: String) {
  let face = CGFont(CGDataProvider(data: try! Data(contentsOf: URL(fileURLWithPath: fontPath)) as CFData)!)!
  let font = CTFontCreateWithGraphicsFont(face, 12, nil, nil)
  let lines = try! JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: textsPath))) as! [String]
  var out: [[Int]] = []
  for text in lines {
    let s = NSAttributedString(string: text, attributes: [NSAttributedString.Key(kCTFontAttributeName as String): font])
    var glyphs: [Int] = []
    for run in CTLineGetGlyphRuns(CTLineCreateWithAttributedString(s)) as! [CTRun] {
      let used = (CTRunGetAttributes(run) as NSDictionary)[kCTFontAttributeName] as! CTFont
      if CTFontCopyPostScriptName(used) != CTFontCopyPostScriptName(font) { continue }
      var g = [CGGlyph](repeating: 0, count: CTRunGetGlyphCount(run))
      CTRunGetGlyphs(run, CFRange(location: 0, length: 0), &g)
      glyphs += g.map { Int($0) }
    }
    out.append(glyphs)
  }
  print(String(data: try! JSONSerialization.data(withJSONObject: out), encoding: .utf8)!)
}

let args = CommandLine.arguments
if args[1] == "read" { read(args[2], args[3]) } else { shape(args[2], args[3]) }
