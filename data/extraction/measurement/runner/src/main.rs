use std::{fs, time::Instant};
fn main() {
    let tools = std::env::args().nth(1).unwrap();
    let pages: Vec<_> = (0..181)
        .map(|i| fs::read_to_string(format!("run/{i}.html")).unwrap())
        .collect();
    let urls = fs::read_to_string("run/urls.txt").unwrap();
    let mut output = vec![];
    for r in 0..4 {
        let start = Instant::now();
        let mut blanks = 0;
        let mut errors = 0;
        for (html, url) in pages.iter().zip(urls.lines()) {
            let text = if tools == "dom" {
                dom_smoothie::Readability::new(html.to_owned(), Some(url), None)
                    .and_then(|mut reader| reader.parse())
                    .ok()
                    .map(|a| a.text_content.to_string())
            } else {
                rs_trafilatura::extract(html).ok().map(|a| a.content_text)
            };
            match text {
                None => errors += 1,
                Some(s) if s.trim().is_empty() => blanks += 1,
                _ => (),
            }
        }
        let ms = start.elapsed().as_secs_f64() * 1000.;
        if r > 0 {
            output.push(format!("[{ms:.3},{blanks},{errors}]"));
        }
    }
    fs::write(
        format!("run/{tools}.json"),
        format!("[{}]", output.join(",")),
    )
    .unwrap();
}
