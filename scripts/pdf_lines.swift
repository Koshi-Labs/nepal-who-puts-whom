import PDFKit
// Text in the order it is seen: lines sorted top to bottom, pieces on one line left to right.
let a = CommandLine.arguments
guard let d = PDFDocument(url: URL(fileURLWithPath: a[1])) else { fatalError("unreadable") }
var out = ""
for i in 0..<d.pageCount {
  let page = d.page(at: i)!
  var pieces: [(x: CGFloat, y: CGFloat, s: String)] = []
  for l in page.selection(for: page.bounds(for: .mediaBox))?.selectionsByLine() ?? [] {
    let b = l.bounds(for: page)
    if let s = l.string?.trimmingCharacters(in: .whitespacesAndNewlines), !s.isEmpty { pieces.append((b.minX, b.midY, s)) }
  }
  pieces.sort { $0.y > $1.y }
  var rows: [[(x: CGFloat, y: CGFloat, s: String)]] = []
  for p in pieces {
    if let last = rows.last, abs(last[0].y - p.y) < 6 { rows[rows.count - 1].append(p) } else { rows.append([p]) }
  }
  out += "\u{0C}\n"
  for r in rows {
    let sorted = r.sorted { $0.x < $1.x }
    out += String(format: "%.0f|", Double(sorted[0].x)) + sorted.map { $0.s }.joined(separator: " ") + "\n"
  }
}
try! out.write(toFile: a[2], atomically: true, encoding: .utf8)
