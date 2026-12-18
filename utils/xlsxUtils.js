const AdmZip = require("adm-zip");

const MAX_XML_BYTES = 10 * 1024 * 1024; // 10 MB batas dekompresi XML

function isZipBuffer(buffer) {
  return (
    Buffer.isBuffer(buffer) &&
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04
  );
}

function decodeXmlEntities(str) {
  return String(str || "")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
      String.fromCodePoint(parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function colRefToIndex(ref) {
  const letters = String(ref || "")
    .replace(/[^A-Za-z]/g, "")
    .toUpperCase();
  let idx = 0;
  for (let i = 0; i < letters.length; i += 1) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, idx - 1);
}

function readEntryText(zip, entryPath) {
  const normalized = entryPath.replace(/^\/+/, "");
  const entry = zip.getEntry(normalized);
  if (!entry) return null;
  if (entry.header && entry.header.size > MAX_XML_BYTES) {
    throw new Error("Ukuran konten XML di dalam file Excel terlalu besar.");
  }
  return entry.getData().toString("utf8");
}

function parseSharedStrings(xml) {
  if (!xml) return [];
  const strings = [];
  const siRegex = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let siMatch;
  while ((siMatch = siRegex.exec(xml)) !== null) {
    const inner = siMatch[1];
    const parts = [];
    const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
    let tMatch;
    while ((tMatch = tRegex.exec(inner)) !== null) {
      parts.push(decodeXmlEntities(tMatch[1]));
    }
    strings.push(parts.join(""));
  }
  return strings;
}

function parseWorkbookSheets(zip) {
  const wbXml = readEntryText(zip, "xl/workbook.xml");
  const relsXml = readEntryText(zip, "xl/_rels/workbook.xml.rels");
  if (!wbXml || !relsXml) {
    throw new Error(
      "Struktur file .xlsx tidak valid (workbook tidak ditemukan).",
    );
  }

  const relMap = new Map();
  const relRegex = /<Relationship\b([^>]+?)\/?>(?:<\/Relationship>)?/g;
  let relMatch;
  while ((relMatch = relRegex.exec(relsXml)) !== null) {
    const attrs = relMatch[1];
    const id = attrs.match(/\bId="([^"]+)"/)?.[1];
    const target = attrs.match(/\bTarget="([^"]+)"/)?.[1];
    if (id && target) {
      const cleanTarget = target.startsWith("xl/")
        ? target
        : `xl/${target.replace(/^\/+/, "")}`;
      relMap.set(id, cleanTarget);
    }
  }

  const sheets = [];
  const sheetRegex = /<sheet\b([^>]+?)\/?>(?:<\/sheet>)?/g;
  let sheetMatch;
  while ((sheetMatch = sheetRegex.exec(wbXml)) !== null) {
    const attrs = sheetMatch[1];
    const name = decodeXmlEntities(attrs.match(/\bname="([^"]+)"/)?.[1] || "");
    const rid = attrs.match(/\br:id="([^"]+)"/)?.[1];
    const target = rid ? relMap.get(rid) : null;
    if (name && target) {
      sheets.push({ name, target });
    }
  }

  if (sheets.length === 0) {
    throw new Error("File .xlsx tidak memiliki lembar kerja (sheet).");
  }

  return sheets;
}

function pickDefaultSheet(sheets) {
  const preferred = sheets.find((s) => /data\s*base|anggota/i.test(s.name));
  if (preferred) return preferred;
  const nonForm = sheets.find((s) => !/form\s*responses/i.test(s.name));
  return nonForm || sheets[0];
}

function parseWorksheetMatrix(sheetXml, sharedStrings) {
  const rows = [];
  const rowNumbers = [];
  const rowRegex = /<row\b([^>]*)>([\s\S]*?)<\/row>/g;
  let rowMatch;

  while ((rowMatch = rowRegex.exec(sheetXml)) !== null) {
    const rowAttrs = rowMatch[1];
    const rowBody = rowMatch[2];
    const rNum = Number(rowAttrs.match(/\br="(\d+)"/)?.[1]) || rows.length + 1;

    const cells = new Map();
    let maxCol = -1;
    const cellRegex = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cellMatch;

    while ((cellMatch = cellRegex.exec(rowBody)) !== null) {
      const attrs = cellMatch[1];
      const body = cellMatch[2] || "";
      const ref = attrs.match(/\br="([^"]+)"/)?.[1];
      const type = attrs.match(/\bt="([^"]+)"/)?.[1] || "";
      const colIdx = ref ? colRefToIndex(ref) : maxCol + 1;
      if (colIdx > maxCol) maxCol = colIdx;

      let value = "";
      if (type === "s") {
        const idxRaw = body.match(/<v\b[^>]*>([\s\S]*?)<\/v>/)?.[1];
        if (idxRaw !== undefined) {
          value = sharedStrings[Number(idxRaw)] ?? "";
        }
      } else if (type === "inlineStr") {
        const parts = [];
        const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
        let tMatch;
        while ((tMatch = tRegex.exec(body)) !== null) {
          parts.push(decodeXmlEntities(tMatch[1]));
        }
        value = parts.join("");
      } else {
        const vRaw = body.match(/<v\b[^>]*>([\s\S]*?)<\/v>/)?.[1];
        if (vRaw !== undefined) {
          value = decodeXmlEntities(vRaw);
        }
      }

      cells.set(colIdx, String(value).trim());
    }

    if (maxCol >= 0) {
      const rowArr = [];
      let hasContent = false;
      for (let i = 0; i <= maxCol; i += 1) {
        const val = cells.get(i) || "";
        if (val !== "") hasContent = true;
        rowArr.push(val);
      }
      if (hasContent) {
        rows.push(rowArr);
        rowNumbers.push(rNum);
      }
    }
  }

  return { rows, rowNumbers };
}

function parseXlsxBuffer(buffer, requestedSheetName = null) {
  if (!isZipBuffer(buffer)) {
    throw new Error("File bukan dokumen Excel (.xlsx) yang valid.");
  }

  const zip = new AdmZip(buffer);
  const sheets = parseWorkbookSheets(zip);
  const sheetNames = sheets.map((s) => s.name);

  let selected = null;
  if (requestedSheetName) {
    selected = sheets.find((s) => s.name === requestedSheetName);
  }
  if (!selected) {
    selected = pickDefaultSheet(sheets);
  }

  const sharedStringsXml = readEntryText(zip, "xl/sharedStrings.xml");
  const sharedStrings = parseSharedStrings(sharedStringsXml);
  const sheetXml = readEntryText(zip, selected.target);
  if (!sheetXml) {
    throw new Error(`Sheet "${selected.name}" tidak dapat dibaca.`);
  }

  const { rows, rowNumbers } = parseWorksheetMatrix(sheetXml, sharedStrings);

  return {
    sheetNames,
    selectedSheet: selected.name,
    rows,
    rowNumbers,
  };
}

module.exports = {
  isZipBuffer,
  parseXlsxBuffer,
};
