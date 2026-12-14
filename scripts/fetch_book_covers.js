const fs = require('fs');
const path = require('path');

const DATA_PATH = path.join(__dirname, '..', '_data', 'bookshelf.json');
const OUT_DIR = path.join(__dirname, '..', 'assets', 'images', 'bookshelf');

function slugify(str) {
  return String(str)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

async function fetchCoverForBook(book) {
  const slug = slugify(book.title);
  const localRel = `/assets/images/bookshelf/${slug}.jpg`;
  const localAbs = path.join(OUT_DIR, `${slug}.jpg`);

  if (fs.existsSync(localAbs)) {
    return localRel;
  }

  const q = new URLSearchParams({
    title: book.title,
    author: book.author || '',
    limit: '3'
  });

  const res = await fetch(`https://openlibrary.org/search.json?${q.toString()}`);
  if (!res.ok) return book.cover || null;

  const data = await res.json();
  const doc = (data.docs || []).find((d) => d.cover_i);
  if (!doc || !doc.cover_i) {
    console.log(`No cover found on Open Library for: ${book.title}`);
    return book.cover || null;
  }

  const imgUrl = `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`;
  const imgRes = await fetch(imgUrl);
  if (!imgRes.ok) return book.cover || null;

  const buf = Buffer.from(await imgRes.arrayBuffer());
  fs.writeFileSync(localAbs, buf);
  console.log(`Saved ${localRel} (${buf.length} bytes)`);
  return localRel;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const books = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  let updated = false;

  for (const book of books) {
    const coverPath = await fetchCoverForBook(book);
    if (coverPath && book.cover !== coverPath) {
      book.cover = coverPath;
      updated = true;
    }
  }

  if (updated) {
    fs.writeFileSync(DATA_PATH, JSON.stringify(books, null, 2) + '\n', 'utf8');
    console.log('Updated _data/bookshelf.json with local cover paths.');
  } else {
    console.log('All book covers already persisted.');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
