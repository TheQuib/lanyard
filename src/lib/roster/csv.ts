/**
 * RFC 4180 CSV parser. Handles quoted fields, escaped quotes, commas and line
 * breaks inside quotes, CRLF/LF/CR endings and a UTF-8 BOM. Detects ; and tab
 * delimiters from the header line.
 */
export function parseCsv(text: string): string[][] {
	if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
	const delimiter = detectDelimiter(text);
	const rows: string[][] = [];
	let row: string[] = [];
	let field = '';
	let inQuotes = false;
	let i = 0;

	const endField = () => {
		row.push(field);
		field = '';
	};
	const endRow = () => {
		endField();
		if (row.length > 1 || row[0] !== '') rows.push(row);
		row = [];
	};

	while (i < text.length) {
		const c = text[i];
		if (inQuotes) {
			if (c === '"') {
				if (text[i + 1] === '"') {
					field += '"';
					i += 2;
					continue;
				}
				inQuotes = false;
			} else {
				field += c;
			}
			i++;
			continue;
		}
		if (c === '"' && field === '') {
			inQuotes = true;
		} else if (c === delimiter) {
			endField();
		} else if (c === '\r') {
			endRow();
			if (text[i + 1] === '\n') i++;
		} else if (c === '\n') {
			endRow();
		} else {
			field += c;
		}
		i++;
	}
	if (field !== '' || row.length > 0) endRow();
	return rows;
}

function detectDelimiter(text: string): string {
	const nl = text.search(/\r|\n/);
	const firstLine = nl === -1 ? text : text.slice(0, nl);
	const counts = [',', ';', '\t'].map((d) => [d, firstLine.split(d).length] as const);
	counts.sort((a, b) => b[1] - a[1]);
	return counts[0][1] > 1 ? counts[0][0] : ',';
}

/** Decodes an uploaded file: UTF-8 if valid, otherwise Windows-1252 (older Excel exports). */
export function decodeCsvBytes(bytes: ArrayBuffer | Uint8Array): string {
	try {
		return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
	} catch {
		return new TextDecoder('windows-1252').decode(bytes);
	}
}
