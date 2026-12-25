use std::io::{self, Read};
fn main() {
    let mut input = String::new();
    io::stdin().read_to_string(&mut input).unwrap();
    let mut reader = dom_smoothie::Readability::new(input, None, None).unwrap();
    println!("{}", reader.parse().unwrap().text_content);
}
