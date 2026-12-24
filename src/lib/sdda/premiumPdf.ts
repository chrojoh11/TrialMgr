import { PDFDocument, PDFString, StandardFonts, rgb } from 'pdf-lib';
import { webLink, type Section } from './premium';
export async function premiumPdf(
  data: { sections: Section[]; form: Section[] },
  paperOnly: boolean,
  ready: boolean
) {
  const doc = await PDFDocument.create();
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.11, 0.22, 0.31),
    teal = rgb(0.02, 0.39, 0.38);
  let page: ReturnType<typeof doc.addPage>,
    y = 0;
  function render(sections: Section[], title: string) {
    function next() {
      page = doc.addPage([612, 792]);
      page.drawRectangle({ x: 0, y: 720, width: 612, height: 72, color: ink });
      page.drawText('SDDA   /   ' + title, {
        x: 44,
        y: 747,
        font: bold,
        size: 18,
        color: rgb(1, 1, 1),
      });
      page.drawText((ready ? '' : 'DRAFT   /   ') + 'SDDA     •     ' + doc.getPageCount(), {
        x: 44,
        y: 26,
        font: bold,
        size: 10,
        color: teal,
      });
      y = 688;
    }
    next();
    for (const [heading, rows] of sections) {
      if (y < 108) next();
      for (const [i, block] of [heading, ...rows].entries()) {
        const link = i ? webLink(block) : null;
        const font = i ? normal : bold,
          size = i ? 10.5 : 14;
        function draw(line: string) {
          if (y < 54) next();
          page.drawText(line, { x: 44, y, font, size, color: i && !link ? ink : teal });
          if (link && line) {
            const right = 44 + font.widthOfTextAtSize(line, size);
            page.drawLine({
              start: { x: 44, y: y - 2 },
              end: { x: right, y: y - 2 },
              thickness: 0.5,
              color: teal,
            });
            page.node.addAnnot(
              doc.context.register(
                doc.context.obj({
                  Type: 'Annot',
                  Subtype: 'Link',
                  Rect: [44, y - 3, right, y + size],
                  Border: [0, 0, 0],
                  A: {
                    Type: 'Action',
                    S: 'URI',
                    URI: PDFString.of(
                      link.href.replace(/[()]/g, (c) => (c === '(' ? '%28' : '%29'))
                    ),
                  },
                })
              )
            );
          }
          y -= i ? 16 : 22;
        }
        for (const paragraph of (link?.label || block).replace(/\t/g, '    ').split(/\r?\n/)) {
          let line = '';
          for (const word of paragraph.split(' ')) {
            if (font.widthOfTextAtSize(line + word, size) > 520 && line.trim()) {
              draw(line.trimEnd());
              line = '';
            }
            for (const ch of word) {
              if (font.widthOfTextAtSize(line + ch, size) > 520) {
                draw(line);
                line = '';
              }
              line += ch;
            }
            line += ' ';
          }
          draw(line.trimEnd());
        }
        y += i && title === 'Paper entry form' ? -7 : -2;
      }
      y -= 10;
    }
  }
  if (!paperOnly) render(data.sections, 'Premium list');
  render(data.form, 'Paper entry form');
  return doc.save();
}
