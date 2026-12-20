"""Convert a bounded, inert Wiki rendered fragment into plain-text paragraphs."""
import sys
from html.parser import HTMLParser

VOID = set("area base br col embed hr img input link meta param source track wbr".split())
BLOCK = set("p div br blockquote li tr pre h1 h2 h3 h4 h5 h6 section poem".split())
HIDE = set("script style head nav footer figure noscript template iframe object".split())
HIDE_CLASSES = set("ws-noexport noprint mw-editsection reference references reflist mw-references-wrap hatnote dablink disambig navigation searchaux headertemplate ws-summary pagetext pagerange pagenum mw-hidden-catlinks".split())

class Text(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []
        self.hidden = 0
        self.out = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        hidden = tag in HIDE or bool(HIDE_CLASSES.intersection((a.get("class") or "").lower().split())) or a.get("id") == "headertemplate" or "hidden" in a
        if not self.hidden and not hidden and tag in BLOCK:
            self.out.append("\n")
        if tag not in VOID:
            self.stack.append((tag, hidden))
            self.hidden += int(hidden)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID:
            self.handle_endtag(tag)

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == tag:
                was = self.hidden
                self.hidden -= sum(int(h) for _, h in self.stack[i:])
                del self.stack[i:]
                if not was and tag in BLOCK:
                    self.out.append("\n")
                return

    def handle_data(self, data):
        if not self.hidden:
            self.out.append(data.replace("\ufeff", ""))

def main():
    raw = sys.stdin.buffer.read(512001)
    if len(raw) > 512000:
        raise ValueError("HTML too large")
    parser = Text()
    parser.feed(raw.decode("utf-8"))
    parser.close()
    for part in "".join(parser.out).splitlines():
        clean = " ".join(part.split())
        if clean:
            print(clean)

if __name__ == "__main__":
    main()
