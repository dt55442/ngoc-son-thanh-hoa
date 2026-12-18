import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const MAIN_FILE = path.join(ROOT, 'js', 'xuong2.js');
const PARTS_DIR = path.join(ROOT, 'js', 'xuong2');

export function readXuong2Source() {
  const parts = [];
  let names = [];
  try {
    names = fs.readdirSync(PARTS_DIR).filter(n => n.endsWith('.js')).sort();
  } catch {
    names = [];
  }
  for (const name of names) {
    parts.push(fs.readFileSync(path.join(PARTS_DIR, name), 'utf8'));
  }
  parts.push(fs.readFileSync(MAIN_FILE, 'utf8'));
  return parts.join('\n');
}
