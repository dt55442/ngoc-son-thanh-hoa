// js/xuong2/xuong1-loc-thanh-form.js ? t?ch t? js/xuong2.js (Pha 2 d?n d?p tab C?ng ?o?n SX)
import { initLucide, requireEditPermission } from '../cloud.js';
import { ensureXlsx } from '../xlsx-lazy.js';
import { state } from '../state.js';
import { trackDeleted } from '../tombstone.js';
import { escapeHTML, formatDateDDMMYY, showToast } from '../utils.js';
import { fmtKg, fmtRatio, setX2SelectOptions } from './core.js';
import { updateXuong2CardCounts } from './launcher.js';
import { hrX1AssignmentsAt, sumPosHoursSplitX1, x1Snapshot, x1WorkerRows, x1RenderDayCards, syncX1EditBanner, X1_CHAIN_SPECS, x1ChainSpecByKey, x1Id, x1SrcTypeOf, x1SrcSupplierOf, x1ValidIsoDate, x1ChainSrcGroups, x1ChainSrcFieldOf, x1ChainFindSrc, x1ChainIsAltSrc, x1LocThanhAllocationsOfRecord, x1LocThanhPotentialOfBo, x1ChainRemainingOf, x1ChainPending, saveX1Chain } from './xuong1.js';
import { x1BoLengthsOfRec, x1BoWidthsOfRec } from './xuong1-chain.js';
import { ltSelectedLots, x1LocThanhModeOf, x1LocThanhLengthsForForm, x1LtRenderSourceOptions, x1LtReadSourceAllocations, x1LtUpdateInputTotal, X1_LT_CLASSES, X1_BO_XO_CLASSES, parseArithmeticExpression, parseX1MatrixValue, finalizeX1LocThanhExpressionInputs, x1LtNormMatrixRows, ltMatrixUi, ltMatrixLegacyUi, x1LtMatrixRead, x1LtTicketExport, x1LtRefreshRowTotals, x1LtDimensionSummaryHtml, x1LtReferenceHtml, x1LocThanhMobileRecordHtml, x1LocThanhReadLengthRows, syncX1LocThanhMode, applyX1LtParsedRows, resetX1ChainForm } from './xuong1-loc-thanh.js';

  const X1_LT_BATCH_COLUMNS = [
    'Ngày', 'Mã lô và kg', 'Hình thức', 'Loại nan',
    'Chiều dài mm', 'Bản rộng ly', 'Khối lượng kg', 'Đóng lô'
  ];
  let x1LtBatchPreview = null;
  let x1LtImportSequence = 0;

  function x1LtBatchKey(value) {
    return String(value == null ? '' : value).trim()
      .replace(/[đĐ]/g, 'd')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
  }
  function x1LtBatchNumber(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    let text = String(value == null ? '' : value).trim().replace(/\s/g, '');
    if (!text) return null;
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(text)) {
      text = text.replace(/\./g, '').replace(',', '.');
    } else if (text.includes(',') && text.includes('.')) {
      text = text.lastIndexOf(',') > text.lastIndexOf('.')
        ? text.replace(/\./g, '').replace(',', '.')
        : text.replace(/,/g, '');
    } else if (text.includes(',')) {
      text = text.replace(',', '.');
    }
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;
    const number = Number(text);
    return Number.isFinite(number) ? number : null;
  }
  function x1LtBatchDate(value) {
    if (value instanceof Date && Number.isFinite(value.getTime())) {
      return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}-${String(value.getUTCDate()).padStart(2, '0')}`;
    }
    let serial = null;
    if (typeof value === 'number' && Number.isFinite(value)) {
      serial = value;
    } else if (typeof value === 'string') {
      const numericText = value.trim();
      if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(numericText)) {
        const number = Number(numericText);
        if (Number.isFinite(number)) serial = number;
      }
    }
    if (serial !== null) {
      if (serial >= 20000 && serial < 80000) {
        const date = new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000);
        return x1LtBatchDate(date);
      }
      return '';
    }
    const text = String(value == null ? '' : value).trim();
    let match = text.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/);
    let year, month, day;
    if (match) {
      year = Number(match[1]); month = Number(match[2]); day = Number(match[3]);
    } else {
      match = text.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/);
      if (!match) return '';
      day = Number(match[1]); month = Number(match[2]); year = Number(match[3]);
      if (year < 100) year += year >= 70 ? 1900 : 2000;
    }
    if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) return '';
    const check = new Date(Date.UTC(year, month - 1, day));
    if (check.getUTCFullYear() !== year || check.getUTCMonth() + 1 !== month || check.getUTCDate() !== day) return '';
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  function x1LtBatchMode(value) {
    const key = x1LtBatchKey(value).replace(/-/g, ' ');
    if (key === 'loc thanh' || key === 'loc thanh x1') return 'loc-thanh';
    if (key === 'bo xo' || key === 'bo xo x1') return 'bo-xo';
    return '';
  }
  function x1LtBatchClass(value, mode) {
    const key = x1LtBatchKey(value);
    if (key === 'loai' || key === 'kl loai' || key === 'loai nan') return 'loai';
    if (mode === 'bo-xo') {
      if (key === 'bo' || key === 'kl bo' || key === 'bo xo') return 'bo';
      return '';
    }
    if (key === 'a') return 'A';
    if (key === 'a1') return 'A1';
    if (key === 'nonbt' || key === 'non banh te' || key === 'banh te') return 'nonbt';
    if (key === 'bau' || key === 'cat dau') return 'bau';
    if (key === 'b' || key === 'bnont' || key === 'b non top') return 'bnont';
    return '';
  }
  function x1LtBatchDone(value, defaultValue) {
    const key = x1LtBatchKey(value);
    if (!key) return defaultValue == null ? false : defaultValue;
    if (['1', 'co', 'dong', 'da dong', 'chot', 'true', 'yes'].includes(key)) return true;
    if (['0', 'khong', 'mo', 'chua dong', 'false', 'no'].includes(key)) return false;
    return null;
  }
  function x1LtBatchLotAllocations(value) {
    const text = String(value == null ? '' : value).trim();
    if (!text) return { allocations: [], error: 'Thiếu mã lô và khối lượng theo lô.' };
    const allocations = [];
    const seen = new Set();
    for (const token of text.split(';')) {
      const match = token.trim().match(/^(.+?)\s*:\s*([0-9][0-9.,]*)\s*(?:kg)?$/i);
      if (!match) return { allocations: [], error: `Cú pháp lô không hợp lệ: "${token.trim()}". Dùng MãLô:200kg;MãLô2:300kg.` };
      const code = match[1].trim();
      const qtyKg = x1LtBatchNumber(match[2]);
      const key = x1LtBatchKey(code);
      if (!key || !Number.isFinite(qtyKg) || qtyKg <= 0) {
        return { allocations: [], error: `Mã lô hoặc kg không hợp lệ: "${token.trim()}".` };
      }
      if (seen.has(key)) return { allocations: [], error: `Mã lô "${code}" bị lặp.` };
      seen.add(key);
      allocations.push({ code, qtyKg });
    }
    return allocations.length ? { allocations, error: '' } : { allocations: [], error: 'Chưa có mã lô hợp lệ.' };
  }
  function x1LtBatchParseTsv(text) {
    const rows = [];
    let row = [], cell = '', quoted = false;
    const input = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    for (let i = 0; i < input.length; i++) {
      const char = input[i];
      if (quoted) {
        if (char === '"' && input[i + 1] === '"') { cell += '"'; i++; }
        else if (char === '"') quoted = false;
        else cell += char;
      } else if (char === '"' && !cell) {
        quoted = true;
      } else if (char === '\t') {
        row.push(cell); cell = '';
      } else if (char === '\r' || char === '\n') {
        if (char === '\r' && input[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else {
        cell += char;
      }
    }
    row.push(cell);
    if (row.some(value => String(value).trim())) rows.push(row);
    return rows;
  }
  function x1LtBatchHeaderMap(headers) {
    const aliases = {
      date: ['ngay'],
      lots: ['ma lo va kg', 'ma lo kg', 'ma lo'],
      mode: ['hinh thuc'],
      kind: ['loai nan', 'phan loai'],
      length: ['chieu dai mm', 'chieu dai'],
      width: ['ban rong ly', 'ban rong mm', 'ban rong'],
      kg: ['khoi luong kg', 'khoi luong', 'kg'],
      done: ['dong lo', 'chot lo']
    };
    const map = {};
    Object.keys(aliases).forEach(field => {
      map[field] = headers.findIndex(header => {
        const key = x1LtBatchKey(header);
        return aliases[field].some(alias => key === alias || key.startsWith(alias + ' '));
      });
    });
    return Object.values(map).every(index => index >= 0) ? map : null;
  }
  function x1LtBatchParseRows(grid) {
    if (!Array.isArray(grid) || !grid.length) return { rows: [], errors: ['Không tìm thấy dữ liệu trong tệp hoặc vùng dán.'] };
    let headerIndex = -1, columns = null;
    for (let i = 0; i < Math.min(grid.length, 20); i++) {
      const candidate = x1LtBatchHeaderMap(Array.isArray(grid[i]) ? grid[i] : []);
      if (candidate) { headerIndex = i; columns = candidate; break; }
    }
    if (!columns) {
      return { rows: [], errors: ['Không tìm thấy đủ 8 cột tiêu đề tiếng Việt: Ngày, Mã lô và kg, Hình thức, Loại nan, Chiều dài mm, Bản rộng ly, Khối lượng kg, Đóng lô.'] };
    }
    const rows = [], errors = [];
    const last = { date: '', lots: '', mode: '', done: null };
    for (let i = headerIndex + 1; i < grid.length; i++) {
      const raw = Array.isArray(grid[i]) ? grid[i] : [];
      if (!raw.some(value => String(value == null ? '' : value).trim())) continue;
      const read = key => raw[columns[key]];
      const dateValue = read('date');
      const dateText = String(dateValue == null ? '' : dateValue).trim();
      const lotsText = String(read('lots') == null ? '' : read('lots')).trim();
      const modeText = String(read('mode') == null ? '' : read('mode')).trim();
      const doneText = String(read('done') == null ? '' : read('done')).trim();
      if (dateValue instanceof Date || typeof dateValue === 'number' || dateText) last.date = dateValue;
      if (lotsText) last.lots = lotsText;
      if (modeText) last.mode = modeText;
      const date = x1LtBatchDate(last.date);
      const parsedLots = x1LtBatchLotAllocations(last.lots);
      const mode = x1LtBatchMode(last.mode);
      const done = x1LtBatchDone(doneText, last.done);
      if (doneText) last.done = done;
      const kind = x1LtBatchClass(read('kind'), mode);
      const length = x1LtBatchNumber(read('length'));
      const width = x1LtBatchNumber(read('width'));
      const kg = x1LtBatchNumber(read('kg'));
      const line = i + 1;
      const rowErrors = [];
      if (!date) rowErrors.push('Ngày trống hoặc không hợp lệ.');
      if (parsedLots.error) rowErrors.push(parsedLots.error);
      if (!mode) rowErrors.push('Hình thức phải là Lọc Thanh hoặc Bó Xô.');
      if (!kind) rowErrors.push('Loại nan không khớp với hình thức đã chọn.');
      if (!Number.isInteger(length) || length < 10 || length > 200) rowErrors.push('Chiều dài phải là số nguyên từ 10 đến 200 mm.');
      if (!Number.isInteger(width) || width < 1 || width > 200) rowErrors.push('Bản rộng phải là số nguyên từ 1 đến 200 ly.');
      if (!Number.isFinite(kg) || kg <= 0) rowErrors.push('Khối lượng phải lớn hơn 0 kg.');
      if (done == null) rowErrors.push('Đóng lô chỉ nhận Có/Không, Đóng/Mở hoặc 1/0.');
      if (rowErrors.length) {
        if (errors.length < 30) errors.push(`Dòng ${line}: ${rowErrors.join(' ')}`);
        continue;
      }
      rows.push({
        date, lotAllocations: parsedLots.allocations, mode, classId: kind,
        lengthMm: length, widthMm: width, kg, done
      });
    }
    if (!rows.length && !errors.length) errors.push('Không có dòng nhập hợp lệ sau hàng tiêu đề.');
    return { rows, errors };
  }
  function x1LtBatchPlanOf(rows) {
    const errors = [];
    if (!Array.isArray(rows) || !rows.length) return { plan: null, errors: ['Không có dòng xem trước để áp dụng.'] };
    const first = rows[0];
    if (!x1LtBatchDate(first && first.date) || x1LtBatchDate(first.date) !== first.date ||
        !['loc-thanh', 'bo-xo'].includes(first.mode) || typeof first.done !== 'boolean') {
      return { plan: null, errors: ['Ngày, hình thức hoặc trạng thái đóng lô không hợp lệ.'] };
    }
    const sourceSignature = allocations => (Array.isArray(allocations) ? allocations : []).map(item =>
      `${x1LtBatchKey(item && item.code)}:${Number(item && item.qtyKg).toFixed(6)}`).sort().join(';');
    const signature = sourceSignature(first.lotAllocations);
    if (!Array.isArray(first.lotAllocations) || !first.lotAllocations.length) {
      return { plan: null, errors: ['Phiếu cần ít nhất một mã lô nguồn.'] };
    }
    const dimensions = new Map();
    let matrixTotal = 0;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i] || {};
      if (row.date !== first.date || row.mode !== first.mode ||
          !!row.done !== !!first.done || sourceSignature(row.lotAllocations) !== signature) {
        if (errors.length < 30) errors.push(`Dòng ${i + 1}: Ngày, lô, hình thức và trạng thái Đóng lô phải thống nhất trong một phiếu.`);
      }
      const classes = first.mode === 'bo-xo' ? X1_BO_XO_CLASSES : X1_LT_CLASSES;
      if (!classes.some(item => item.id === row.classId)) {
        if (errors.length < 30) errors.push(`Dòng ${i + 1}: Loại nan không hợp lệ với hình thức.`);
        continue;
      }
      if (!Number.isInteger(row.lengthMm) || row.lengthMm < 10 || row.lengthMm > 200 ||
          !Number.isInteger(row.widthMm) || row.widthMm < 1 || row.widthMm > 200 ||
          !Number.isFinite(row.kg) || row.kg <= 0) {
        if (errors.length < 30) errors.push(`Dòng ${i + 1}: Kích thước hoặc khối lượng không hợp lệ.`);
        continue;
      }
      const key = `${row.widthMm}|${row.lengthMm}|${row.classId}`;
      dimensions.set(key, (dimensions.get(key) || 0) + row.kg);
      matrixTotal += row.kg;
    }
    const sourceRecords = Array.isArray(state.xuong1BoRecords) ? state.xuong1BoRecords : [];
    const sources = [];
    const seenSources = new Set();
    first.lotAllocations.forEach(item => {
      const codeKey = x1LtBatchKey(item && item.code);
      if (!codeKey || seenSources.has(codeKey) || !Number.isFinite(Number(item && item.qtyKg)) || Number(item.qtyKg) <= 0) {
        errors.push('Danh sách lô nguồn có mã trống, lặp hoặc khối lượng không hợp lệ.');
        return;
      }
      seenSources.add(codeKey);
      const matches = sourceRecords.filter(source => {
        if (!source) return false;
        const codes = [x1TraceLotCodeOf(source), source.lotCode, source.code]
          .map(x1LtBatchKey).filter(Boolean);
        return codes.includes(codeKey);
      });
      if (matches.length !== 1) {
        errors.push(matches.length ? `Mã lô "${item.code}" khớp nhiều nguồn, cần kiểm tra.` : `Không tìm thấy mã lô nguồn "${item.code}".`);
        return;
      }
      const source = matches[0];
      if (!source.id) {
        errors.push(`Mã lô "${item.code}" không có định danh nguồn hợp lệ.`);
        return;
      }
      const available = Math.max(0, Number(x1LocThanhPotentialOfBo(source, state.x1LocThanhEditId || null)) || 0);
      const qtyKg = Number(item.qtyKg);
      if (qtyKg > available + 1e-9) {
        errors.push(`Lô "${item.code}" còn ${fmtKg(available)} kg, thấp hơn số nhập ${fmtKg(qtyKg)} kg.`);
        return;
      }
      sources.push({ sourceId: source.id, code: item.code, qtyKg });
    });
    const sourceTotal = sources.reduce((sum, item) => sum + item.qtyKg, 0);
    if (matrixTotal > sourceTotal + 1e-9) errors.push('Tổng khối lượng ma trận vượt tổng kg đã ghi theo các lô nguồn.');
    if (errors.length) return { plan: null, errors };
    return {
      plan: {
        date: first.date, mode: first.mode, done: !!first.done, sources,
        matrixRows: [...dimensions.entries()].map(([key, kg]) => {
          const [width, length, classId] = key.split('|');
          return { width: Number(width), length: Number(length), classId, kg };
        }),
        matrixTotal, sourceTotal
      },
      errors: []
    };
  }
  function x1LtBatchRenderPreview(rows, errors) {
    const box = document.getElementById('x1-lt-batch-preview');
    const applyButton = document.getElementById('btn-x1-lt-batch-apply');
    const list = Array.isArray(rows) ? rows : [];
    const issues = Array.isArray(errors) ? errors : [];
    x1LtBatchPreview = { rows: list, errors: issues };
    if (applyButton) applyButton.disabled = issues.length > 0 || !list.length;
    if (!box) return;
    if (!list.length && !issues.length) {
      box.innerHTML = '<p>Chưa có dữ liệu xem trước.</p>';
      return;
    }
    const issueHtml = issues.length
      ? `<div role="alert"><strong>Chưa thể áp dụng:</strong><ul>${issues.map(error => `<li>${escapeHTML(error)}</li>`).join('')}</ul></div>`
      : '';
    const shown = list.slice(0, 100);
    const rowsHtml = shown.map(value => {
      const row = value || {};
      const allocations = Array.isArray(row.lotAllocations) ? row.lotAllocations : [];
      return `<tr><td>${escapeHTML(row.date || '')}</td><td>${escapeHTML(allocations.map(item => `${item && item.code || ''}:${item && item.qtyKg || ''}kg`).join('; '))}</td><td>${row.mode === 'bo-xo' ? 'Bó Xô' : 'Lọc Thanh'}</td><td>${escapeHTML(row.classId || '')}</td><td>${escapeHTML(row.lengthMm == null ? '' : row.lengthMm)}</td><td>${escapeHTML(row.widthMm == null ? '' : row.widthMm)}</td><td>${escapeHTML(row.kg == null ? '' : row.kg)}</td><td>${row.done ? 'Đóng' : 'Mở'}</td></tr>`;
    }).join('');
    box.innerHTML = issueHtml + (list.length
      ? `<p>${list.length} dòng${list.length > shown.length ? ` · đang hiển thị ${shown.length} dòng đầu` : ''}. Chỉ nạp vào biểu mẫu; không tự phân bổ khối lượng ma trận cho từng lô.</p><div style="overflow:auto"><table><thead><tr>${X1_LT_BATCH_COLUMNS.map(label => `<th>${escapeHTML(label)}</th>`).join('')}</tr></thead><tbody>${rowsHtml}</tbody></table></div>`
      : '');
  }
  function openX1LtBatchPanel() {
    x1LtImportSequence++;
    const fileInput = document.getElementById('x1-lt-import-file');
    if (fileInput) fileInput.value = '';
    const panel = document.getElementById('x1-lt-batch-panel');
    const text = document.getElementById('x1-lt-batch-text');
    if (panel) { panel.hidden = false; panel.style.display = ''; }
    if (text) {
      text.value = '';
      if (typeof text.focus === 'function') text.focus();
    }
    x1LtBatchRenderPreview([], []);
    return !!panel;
  }
  function applyX1LtBatchText(options = {}) {
    options = options || {};
    const textInput = document.getElementById('x1-lt-batch-text');
    const text = String(textInput && textInput.value || '').trim();
    if (!text) {
      const preview = x1LtBatchPreview;
      if (preview && preview.rows.length && !preview.errors.length) {
        return options.previewOnly ? true : applyX1LtParsedRows(preview.rows);
      }
      if (!options.previewOnly) showToast('Dán dữ liệu Excel hoặc nhập tệp để xem trước.', 'error');
      return false;
    }
    const parsed = x1LtBatchParseRows(x1LtBatchParseTsv(text));
    const planned = parsed.errors.length ? { errors: [] } : x1LtBatchPlanOf(parsed.rows);
    const errors = parsed.errors.concat(planned.errors || []);
    x1LtBatchRenderPreview(parsed.rows, errors);
    if (options.previewOnly || errors.length) {
      if (errors.length && !options.previewOnly) showToast(errors[0], 'error');
      return !errors.length;
    }
    return applyX1LtParsedRows(parsed.rows);
  }
  async function handleX1LtImportFile(event) {
    const input = event && event.target ? event.target : document.getElementById('x1-lt-import-file');
    const file = input && input.files && input.files[0];
    if (!file) return false;
    openX1LtBatchPanel();
    const sequence = ++x1LtImportSequence;
    const preview = document.getElementById('x1-lt-batch-preview');
    if (preview) preview.textContent = 'Đang đọc tệp Excel…';
    try {
      await ensureXlsx();
      if (sequence !== x1LtImportSequence) return false;
      const xlsx = typeof window !== 'undefined' ? window.XLSX : null;
      if (!xlsx || !xlsx.utils || typeof xlsx.read !== 'function' || typeof xlsx.utils.sheet_to_json !== 'function') {
        throw new Error('Thư viện Excel chưa sẵn sàng.');
      }
      let data;
      if (typeof file.arrayBuffer === 'function') {
        data = await file.arrayBuffer();
      } else if (typeof FileReader !== 'undefined') {
        data = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(new Error('Không đọc được tệp đã chọn.'));
          reader.readAsArrayBuffer(file);
        });
      } else {
        throw new Error('Trình duyệt không hỗ trợ đọc tệp Excel này.');
      }
      if (sequence !== x1LtImportSequence) return false;
      const workbook = xlsx.read(data, { type: 'array', cellDates: true });
      const sheetName = workbook && Array.isArray(workbook.SheetNames) ? workbook.SheetNames[0] : '';
      const sheet = sheetName && workbook.Sheets && workbook.Sheets[sheetName];
      if (!sheet) throw new Error('Tệp Excel không có trang tính dữ liệu.');
      const grid = xlsx.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: '' });
      const parsed = x1LtBatchParseRows(grid);
      const planned = parsed.errors.length ? { errors: [] } : x1LtBatchPlanOf(parsed.rows);
      x1LtBatchRenderPreview(parsed.rows, parsed.errors.concat(planned.errors || []));
      if (parsed.errors.length || (planned.errors || []).length) {
        showToast('Tệp đã đọc nhưng có lỗi; kiểm tra phần xem trước.', 'error');
      }
      return !parsed.errors.length && !(planned.errors || []).length;
    } catch (error) {
      if (sequence === x1LtImportSequence) {
        const message = error && error.message ? error.message : 'Lỗi không xác định.';
        x1LtBatchRenderPreview([], [`Không thể nhập tệp Excel: ${message}`]);
        showToast('Không thể nhập tệp Excel. Hãy thử lại hoặc dán dữ liệu.', 'error');
      }
      return false;
    } finally {
      if (sequence === x1LtImportSequence && input) input.value = '';
    }
  }
  async function downloadX1LtTemplate() {
    try {
      await ensureXlsx();
      const xlsx = typeof window !== 'undefined' ? window.XLSX : null;
      if (!xlsx || !xlsx.utils || typeof xlsx.writeFile !== 'function') throw new Error('Thư viện Excel chưa sẵn sàng.');
      const sheet = xlsx.utils.aoa_to_sheet([X1_LT_BATCH_COLUMNS]);
      sheet['!cols'] = [{ wch: 16 }, { wch: 32 }, { wch: 18 }, { wch: 20 }, { wch: 16 }, { wch: 16 }, { wch: 18 }, { wch: 14 }];
      const book = xlsx.utils.book_new();
      xlsx.utils.book_append_sheet(book, sheet, 'Nhap Loc Thanh');
      xlsx.writeFile(book, 'mau-nhap-loc-thanh-bo-xo.xlsx');
      return true;
    } catch (error) {
      showToast('Không tải được mẫu Excel. Kiểm tra kết nối rồi thử lại.', 'error');
      return false;
    }
  }
  function openX1LtPaperForm() {
    if (typeof window === 'undefined' || typeof window.open !== 'function') {
      showToast('Trình duyệt không hỗ trợ mở phiếu in.', 'error');
      return false;
    }
    const printWindow = window.open('', '_blank');
    if (!printWindow || !printWindow.document) {
      showToast('Trình duyệt đang chặn cửa sổ in; hãy cho phép cửa sổ bật lên.', 'error');
      return false;
    }
    const date = (document.getElementById('x1-loc-thanh-date') || {}).value || '';
    const mode = x1LocThanhModeOf();
    const done = !!(document.getElementById('x1-loc-thanh-done') || {}).checked;
    const allocations = x1LtReadSourceAllocations().map(item => {
      const source = (state.xuong1BoRecords || []).find(record => record.id === item.sourceId);
      return {
        code: source ? (x1TraceLotCodeOf(source) || source.lotCode || item.sourceId) : item.sourceId,
        qtyKg: item.qtyIn
      };
    });
    const matrix = x1LtMatrixRead();
    const classes = mode === 'bo-xo' ? X1_BO_XO_CLASSES : X1_LT_CLASSES;
    let matrixRows = [];
    if (matrix && Array.isArray(matrix.rows)) {
      matrix.rows.forEach(row => {
        const values = row.weights || row.counts || {};
        classes.forEach(kind => {
          const kg = Number(values[kind.id]) || 0;
          if (kg > 0) matrixRows.push(`<tr><td>${row.width == null ? '—' : escapeHTML(row.width)}</td><td>${escapeHTML(row.len)}</td><td>${escapeHTML(kind.label)}</td><td>${escapeHTML(kg)}</td></tr>`);
        });
      });
    } else {
      matrixRows = x1LocThanhReadLengthRows().map(row =>
        `<tr><td>—</td><td>${escapeHTML(row.len)}</td><td>Khối lượng</td><td>${escapeHTML(row.kg)}</td></tr>`);
    }
    if (!matrixRows.length) matrixRows.push('<tr><td colspan="4">Chưa nhập ma trận</td></tr>');
    const sourceRows = allocations.length
      ? allocations.map(item => `<tr><td>${escapeHTML(item.code)}</td><td>${escapeHTML(item.qtyKg)}</td></tr>`).join('')
      : '<tr><td colspan="2">Chưa chọn lô nguồn</td></tr>';
    const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Phiếu Lọc Thanh / Bó Xô</title><style>body{font:14px Arial,sans-serif;color:#111;margin:24px}h1{text-align:center;font-size:20px}table{border-collapse:collapse;width:100%;margin:12px 0}th,td{border:1px solid #555;padding:6px;text-align:left}.sign{display:flex;justify-content:space-between;margin-top:48px}.sign div{width:30%;text-align:center}@media print{body{margin:12mm}}</style></head><body><h1>PHIẾU ${mode === 'bo-xo' ? 'BÓ XÔ' : 'LỌC THANH'}</h1><p><strong>Ngày:</strong> ${escapeHTML(date || '—')} &nbsp; <strong>Đóng lô:</strong> ${done ? 'Có' : 'Không'}</p><h2>Lô nguồn (Mã lô · kg)</h2><table><thead><tr><th>Mã lô</th><th>Kg lấy</th></tr></thead><tbody>${sourceRows}</tbody></table><h2>Chi tiết kích thước</h2><table><thead><tr><th>Bản rộng (ly)</th><th>Chiều dài (mm)</th><th>Loại nan</th><th>Khối lượng (kg)</th></tr></thead><tbody>${matrixRows.join('')}</tbody></table><div class="sign"><div>Người nhập<br><br><br>........................</div><div>Người kiểm tra<br><br><br>........................</div><div>Người xác nhận<br><br><br>........................</div></div><script>window.onload=function(){window.focus();window.print();};</script></body></html>`;
    try {
      printWindow.document.open();
      printWindow.document.write(html);
      printWindow.document.close();
      return true;
    } catch (error) {
      try { printWindow.close(); } catch (_) { /* no-op */ }
      showToast('Không thể tạo phiếu in.', 'error');
      return false;
    }
  }

  function x1TraceLotCodeOf(record, seen = new Set()) {
    if (!record || seen.has(record)) return '';
    seen.add(record);
    // Ưu tiên liên kết sống: mã lô Sấy Sinh có thể được sửa sau, vì vậy
    // không được lấy mã cũ đã snapshot ở công đoạn phía sau làm kết quả truy vết.
    if (record.saySinhId) {
      const saySinh = (state.xuong1SaySinhRecords || []).find(r => r.id === record.saySinhId);
      if (saySinh && String(saySinh.code || '').trim()) return String(saySinh.code).trim();
    }
    if (Array.isArray(record.lotAllocations) && record.lotAllocations.length) {
      const liveCodes = [];
      record.lotAllocations.forEach(allocation => {
        const source = (state.xuong1BoRecords || []).find(r => r.id === (allocation && allocation.sourceId)) ||
          (state.xuong1PhoiSayRecords || []).find(r => r.id === (allocation && allocation.sourceId));
        const code = source ? x1TraceLotCodeOf(source, seen) : String(allocation && allocation.lotCode || '').trim();
        if (code && !liveCodes.includes(code)) liveCodes.push(code);
      });
      if (liveCodes.length) return liveCodes.join(' + ');
    }
    if (Array.isArray(record.sourceAllocations)) {
      const liveCodes = [];
      for (const allocation of record.sourceAllocations) {
        const sourceType = String(allocation && allocation.sourceType || '');
        const records = sourceType === 'locOng'
          ? state.xuong1LocOngRecords
          : sourceType === 'catMat'
            ? state.xuong1CatMatRecords
            : sourceType === 'bo'
              ? state.xuong1BoRecords
              : sourceType === 'phoiSay'
                ? state.xuong1PhoiSayRecords
                : null;
        const parent = records && records.find(r => r.id === (allocation && allocation.sourceId));
        const code = parent ? x1TraceLotCodeOf(parent, seen) : '';
        if (code && !liveCodes.includes(code)) liveCodes.push(code);
      }
      if (liveCodes.length) return liveCodes.join(' + ');
    }
    if (record.bocId) {
      const boc = (state.xuong1BocRecords || []).find(r => r.id === record.bocId);
      const code = boc ? x1TraceLotCodeOf(boc, seen) : '';
      if (code) return code;
    }
    if (record.locOngId) {
      const locOng = (state.xuong1LocOngRecords || []).find(r => r.id === record.locOngId);
      const code = locOng ? x1TraceLotCodeOf(locOng, seen) : '';
      if (code) return code;
    }
    if (record.catMatId) {
      const catMat = (state.xuong1CatMatRecords || []).find(r => r.id === record.catMatId);
      const code = catMat ? x1TraceLotCodeOf(catMat, seen) : '';
      if (code) return code;
    }
    if (record.boId) {
      const bo = (state.xuong1BoRecords || []).find(r => r.id === record.boId);
      const code = bo ? x1TraceLotCodeOf(bo, seen) : '';
      if (code) return code;
    }
    if (record.phoiSayId) {
      const phoiSay = (state.xuong1PhoiSayRecords || []).find(r => r.id === record.phoiSayId);
      const code = phoiSay ? x1TraceLotCodeOf(phoiSay, seen) : '';
      if (code) return code;
    }
    const upstream = [
      ['bocId', state.xuong1BocRecords],
      ['locOngId', state.xuong1LocOngRecords],
      ['catMatId', state.xuong1CatMatRecords],
      ['boId', state.xuong1BoRecords],
      ['phoiSayId', state.xuong1PhoiSayRecords]
    ];
    for (const [field, records] of upstream) {
      if (!record[field]) continue;
      const parent = (records || []).find(r => r.id === record[field]);
      const code = x1TraceLotCodeOf(parent, seen);
      if (code) return code;
    }
    const savedCode = String(record.lotCode || record.srcLotCode || record.srcCode || '').trim();
    if (savedCode) return savedCode;
    return '';
  }
  function x1BoSourceBocRecordsOf(sourceGroup) {
    const bocs = new Map();
    const visited = new Set();
    const visit = record => {
      if (!record || visited.has(record.id)) return;
      visited.add(record.id);
      const boc = (state.xuong1BocRecords || []).find(r => r.id === record.id);
      if (boc) {
        bocs.set(boc.id, boc);
        return;
      }
      const links = [
        ['bocId', state.xuong1BocRecords],
        ['locOngId', state.xuong1LocOngRecords],
        ['catMatId', state.xuong1CatMatRecords],
        ['boId', state.xuong1BoRecords],
        ['phoiSayId', state.xuong1PhoiSayRecords]
      ];
      links.forEach(([field, records]) => {
        const parent = record[field] && (records || []).find(r => r.id === record[field]);
        if (parent) visit(parent);
      });
    };
    (sourceGroup && sourceGroup.sources || []).forEach(source => {
      const record = source.record || (source.sourceType === 'locOng'
        ? (state.xuong1LocOngRecords || []).find(r => r.id === source.sourceId)
        : (state.xuong1CatMatRecords || []).find(r => r.id === source.sourceId));
      visit(record);
    });
    return [...bocs.values()];
  }
  function x1BoSourceOriginalInputOf(sourceGroup) {
    const bocs = x1BoSourceBocRecordsOf(sourceGroup);
    if (!bocs.length) return null;
    return bocs.reduce((sum, record) => sum + Math.max(0, Number(record.qty) || 0), 0);
  }
  function x1LocThanhLotSaySinhRecordsOf(source) {
    const lots = new Map();
    const visited = new Set();
    const addSaySinh = saySinh => {
      if (saySinh && saySinh.id) lots.set(saySinh.id, saySinh);
    };
    const visitRecord = record => {
      if (!record) return;
      const key = record.id ? `record:${record.id}` : `obj:${String(record.code || record.lotCode || '')}`;
      if (visited.has(key)) return;
      visited.add(key);
      if (record.saySinhId) {
        const saySinh = (state.xuong1SaySinhRecords || []).find(r => r.id === record.saySinhId);
        if (saySinh) addSaySinh(saySinh);
      }
      if (record.bocId) {
        const boc = (state.xuong1BocRecords || []).find(r => r.id === record.bocId);
        if (boc && boc.saySinhId) {
          const saySinh = (state.xuong1SaySinhRecords || []).find(r => r.id === boc.saySinhId);
          if (saySinh) addSaySinh(saySinh);
        }
      }
      if (record.locOngId) visitRecord((state.xuong1LocOngRecords || []).find(r => r.id === record.locOngId));
      if (record.catMatId) visitRecord((state.xuong1CatMatRecords || []).find(r => r.id === record.catMatId));
      (Array.isArray(record.sourceAllocations) ? record.sourceAllocations : []).forEach(allocation => {
        const sourceType = String(allocation && allocation.sourceType || '');
        const parent = sourceType === 'locOng'
          ? (state.xuong1LocOngRecords || []).find(r => r.id === allocation.sourceId)
          : sourceType === 'catMat'
            ? (state.xuong1CatMatRecords || []).find(r => r.id === allocation.sourceId)
            : null;
        if (parent) visitRecord(parent);
      });
    };
    if (source) visitRecord(source);
    if (!lots.size && source) {
      const code = x1TraceLotCodeOf(source);
      if (code) (state.xuong1SaySinhRecords || []).forEach(saySinh => {
        if (String(saySinh.code || '').trim() === code) addSaySinh(saySinh);
      });
    }
    return [...lots.values()];
  }
  function x1LocThanhLotNominalInputOf(source) {
    const lots = x1LocThanhLotSaySinhRecordsOf(source);
    if (!lots.length) {
      if (source && source.nominalSaySinhKg != null && String(source.nominalSaySinhKg).trim() !== '') {
        const nominal = Number(source.nominalSaySinhKg);
        if (Number.isFinite(nominal) && nominal > 0) return nominal;
      }
      return null;
    }
    const nominal = lots.reduce((sum, lot) => sum + Math.max(0, Number(lot.qty) || 0), 0);
    return nominal > 0 ? nominal : null;
  }
  function x1BoSaySinhInputOf(record) {
    return x1LocThanhLotNominalInputOf(record);
  }
  function x1LocThanhRecordFinishedKg(record) {
    if (!record) return null;
    if (Array.isArray(record.matrixRows) && record.matrixRows.length &&
        record.matrixRows.some(row => row && !row.weights)) return null;
    return Math.max(0, parseX1MatrixValue(record.qtyOk));
  }
  function x1LocThanhLotDoneOf(sourceOrId) {
    const id = typeof sourceOrId === 'string' ? sourceOrId : (sourceOrId && sourceOrId.id);
    const bo = (state.xuong1BoRecords || []).find(r => r.id === id);
    if (!bo) return false;
    if (bo.locThanhLotStatus === 'open') return false;
    if (bo.locThanhLotStatus === 'closed') return true;
    return bo.locThanhLotDone === true || bo.locThanhLotClosed === true ||
      bo.finishedClosed === true || bo.lotClosed === true || bo.lotDone === true;
  }
  function x1LocThanhMarkLotDone(sourceOrId, done) {
    const id = typeof sourceOrId === 'string' ? sourceOrId : (sourceOrId && sourceOrId.id);
    const bo = (state.xuong1BoRecords || []).find(r => r.id === id);
    if (!bo) return false;
    if (!requireEditPermission()) return false;
    const nowIso = new Date().toISOString();
    if (done) {
      bo.locThanhLotDone = true;
      bo.locThanhLotStatus = 'closed';
      bo.locThanhDoneAt = nowIso;
      bo.doneAt = bo.doneAt || nowIso;
    } else {
      delete bo.locThanhLotDone;
      delete bo.locThanhLotClosed;
      delete bo.finishedClosed;
      delete bo.lotClosed;
      delete bo.lotDone;
      bo.locThanhLotStatus = 'open';
      delete bo.locThanhDoneAt;
      delete bo.doneAt;
    }
    saveX1Chain(x1ChainSpecByKey('bo'));
    return true;
  }
  function x1LocThanhLotCumulativeFinishedOf(sourceOrId, excludeId) {
    const id = typeof sourceOrId === 'string' ? sourceOrId : (sourceOrId && sourceOrId.id);
    if (!id) return { finishedKg: 0, mixedFinishedKg: 0, singleSessions: 0, mixedSessions: 0,
      unquantifiableOutputSessions: 0, legacyCountOutputSessions: 0, hasUnquantifiableOutput: false };
    let finishedKg = 0;
    let mixedFinishedKg = 0;
    let singleSessions = 0;
    let mixedSessions = 0;
    let unquantifiableOutputSessions = 0;
    let legacyCountOutputSessions = 0;
    (state.xuong1LocThanhRecords || []).forEach(record => {
      if (!record || record.id === excludeId) return;
      const allocations = x1LocThanhAllocationsOfRecord(record);
      if (!allocations.some(a => a.sourceId === id)) return;
      const qty = x1LocThanhRecordFinishedKg(record);
      if (qty == null) {
        unquantifiableOutputSessions++;
        if (Array.isArray(record.matrixRows) && record.matrixRows.length &&
            record.matrixRows.some(row => row && !row.weights)) legacyCountOutputSessions++;
        return;
      }
      if (allocations.length === 1 && allocations[0].sourceId === id) {
        finishedKg += qty;
        if (qty > 1e-9) singleSessions++;
      } else {
        mixedFinishedKg += qty;
        if (qty > 1e-9) mixedSessions++;
      }
    });
    return { finishedKg, mixedFinishedKg, singleSessions, mixedSessions,
      unquantifiableOutputSessions, legacyCountOutputSessions,
      hasUnquantifiableOutput: unquantifiableOutputSessions > 0 };
  }
  function x1LocThanhSelectedMixedSummaryOf(sourceIds, excludeId) {
    const selected = new Set((sourceIds || []).map(id => String(id)).filter(Boolean));
    let qtyKg = 0;
    let sessions = 0;
    (state.xuong1LocThanhRecords || []).forEach(record => {
      if (!record || record.id === excludeId) return;
      const allocations = x1LocThanhAllocationsOfRecord(record);
      if (allocations.length < 2) return;
      if (!allocations.some(a => selected.has(String(a.sourceId)))) return;
      const qty = x1LocThanhRecordFinishedKg(record);
      if (qty == null) return;
      qtyKg += qty;
      if (qty > 1e-9) sessions++;
    });
    return { qtyKg, sessions };
  }
  function x1LocThanhLotProgressOf(sourceOrId, excludeId) {
    const id = typeof sourceOrId === 'string' ? sourceOrId : (sourceOrId && sourceOrId.id);
    const source = typeof sourceOrId === 'string'
      ? (state.xuong1BoRecords || []).find(r => r.id === id)
      : sourceOrId;
    const nominalKg = x1LocThanhLotNominalInputOf(source);
    const cumulative = x1LocThanhLotCumulativeFinishedOf(id, excludeId);
    const closed = x1LocThanhLotDoneOf(source);
    const finishedKg = cumulative.finishedKg;
    const hasUnallocatedMixedOutput = cumulative.mixedFinishedKg > 1e-9;
    const hasUnquantifiableOutput = cumulative.hasUnquantifiableOutput === true;
    const missingDenominator = nominalKg == null || !(Number(nominalKg) > 0);
    let ratioReason = null;
    if (hasUnallocatedMixedOutput) ratioReason = 'mixed_unallocated';
    else if (missingDenominator) ratioReason = 'missing_nominal';
    else if (hasUnquantifiableOutput) ratioReason = cumulative.legacyCountOutputSessions > 0
      ? 'legacy_count' : 'unquantifiable_output';
    const ratio = closed && !hasUnallocatedMixedOutput && !hasUnquantifiableOutput &&
      nominalKg != null && nominalKg > 0
      ? (finishedKg / nominalKg) * 100 : null;
    return { nominalKg, finishedKg, mixedFinishedKg: cumulative.mixedFinishedKg,
      singleSessions: cumulative.singleSessions, mixedSessions: cumulative.mixedSessions,
      unquantifiableOutputSessions: cumulative.unquantifiableOutputSessions,
      legacyCountOutputSessions: cumulative.legacyCountOutputSessions,
      hasUnquantifiableOutput, missingDenominator, closed, ratio, ratioReason };
  }
  function x1LocThanhNoRatioReasonOf(progress) {
    if (!progress) return 'thiếu dữ liệu khối lượng';
    if (progress.mixedFinishedKg > 1e-9 || progress.ratioReason === 'mixed_unallocated') {
      return 'gom hỗn hợp/chưa phân bổ';
    }
    if (progress.nominalKg == null || !(Number(progress.nominalKg) > 0) || progress.ratioReason === 'missing_nominal') {
      return 'thiếu khối lượng danh định';
    }
    if (progress.hasUnquantifiableOutput || progress.ratioReason === 'legacy_count' || progress.ratioReason === 'unquantifiable_output') {
      return progress.legacyCountOutputSessions > 0
        ? 'dữ liệu cũ theo số lượng/chưa quy đổi kg'
        : 'thành phẩm chưa quy đổi được khối lượng kg';
    }
    return 'thiếu dữ liệu khối lượng';
  }
  function x1LocThanhClosedNoRatioLabelOf(progress) {
    return progress && progress.closed
      ? 'Đã chốt — chưa có tỷ lệ (' + x1LocThanhNoRatioReasonOf(progress) + ')'
      : 'Chưa chốt — chưa tính tỷ lệ';
  }

  // ─── SỐ LIỆU HIỂN THỊ (link SỐNG tới nguồn) ────────────────────
  function x1LocThanhSourceSummaryOf(record) {
    const allocations = x1LocThanhAllocationsOfRecord(record);
    const sourceLots = allocations.map(allocation => {
      const source = (state.xuong1BoRecords || []).find(r => r.id === allocation.sourceId) ||
        (state.xuong1PhoiSayRecords || []).find(r => r.id === record.phoiSayId) || null;
      return {
        sourceId: allocation.sourceId,
        lotCode: String((source && x1TraceLotCodeOf(source)) ||
          allocation.lotCode || (source && source.lotCode) || record.lotCode || ''),
        sourceDate: allocation.sourceDate || (source && source.date) || record.srcDate || '',
        srcType: allocation.srcType || (source ? x1SrcTypeOf(source) : (record.srcType || '')),
        supplier: allocation.supplier || (source ? x1SrcSupplierOf(source) : (record.srcSupplier || '')),
        widths: allocation.widths && allocation.widths.length
          ? allocation.widths : x1BoWidthsOfRec(source),
        qtyIn: allocation.qtyIn,
        qtyDryAvailable: allocation.qtyDryAvailable,
        dryAdjustment: allocation.dryAdjustment,
        dryAdjustmentReason: allocation.dryAdjustmentReason || '',
        lotProgress: source ? x1LocThanhLotProgressOf(source) : null
      };
    });

    const unique = values => [...new Set(values.filter(Boolean))];
    return {
      allocations,
      sourceLots,
      lotCode: sourceLots.map(lot => lot.lotCode).filter(Boolean).join(' + '),
      srcType: unique(sourceLots.map(lot => lot.srcType)).join(', '),
      srcSupplier: unique(sourceLots.map(lot => lot.supplier)).join(', '),
      srcDate: sourceLots.map(lot => lot.sourceDate).filter(Boolean).sort()[0] || '',
      srcRoute: sourceLots.length > 1
        ? `${sourceLots.length} lô Bổ, kg đầu ra lưu ở cấp lượt lọc gom`
        : 'Bổ Xưởng 1 → Phơi Sấy → Lọc Thanh'
    };
  }
  function x1ChainDisplay(spec, r) {
    const field = x1ChainSrcFieldOf(spec, r);
    const sourceGroup = spec.sourceGroupForRecord ? spec.sourceGroupForRecord(r) : null;
    const src = sourceGroup || x1ChainFindSrc(spec, r[field]);
    const ltSourceSummary = spec.key === 'locThanh' ? x1LocThanhSourceSummaryOf(r) : null;
    const locThanhBo = spec.key === 'locThanh'
      ? (field === 'phoiSayId'
        ? (state.xuong1BoRecords || []).find(b => b.id === (src && src.boId))
        : src)
      : null;
    const viaAlt = !sourceGroup && spec.altSrcField && field === spec.altSrcField;
    const live = hrX1AssignmentsAt(r.date || '', spec.posMatch);
    const hours = live.length ? sumPosHoursSplitX1(live, r.date || '') : null;
    return {
      date: r.date || '',
      // Nguồn: lấy TỪ NGUỒN (sống) nếu vẫn còn, không thì theo snapshot lúc lưu
      srcType: ltSourceSummary && ltSourceSummary.srcType ||
        (src ? x1SrcTypeOf(src) : (r.srcType || '')),
      srcSupplier: ltSourceSummary && ltSourceSummary.srcSupplier ||
        (src ? x1SrcSupplierOf(src) : (r.srcSupplier || '')),
      srcDate: ltSourceSummary && ltSourceSummary.srcDate ||
        (src ? (src.date || '') : (r.srcDate || '')),
      lotCode: String(ltSourceSummary && ltSourceSummary.lotCode ||
        x1TraceLotCodeOf(src) || (src && src.lotCode) || r.lotCode || r.srcLotCode || ''),
      // Lọc Thanh mới lưu ma trận bản rộng × chiều dài theo kg; dữ liệu cũ giữ nguyên.
      lengths: spec.key === 'bo' ? []
        : (spec.key === 'locThanh' && Array.isArray(r.lengths)
          ? r.lengths.map(Number).filter(n => Number.isFinite(n) && n > 0).sort((a, b) => a - b)
          : (locThanhBo ? x1BoLengthsOfRec(locThanhBo) : [])),
      widths: spec.key === 'bo' ? x1BoWidthsOfRec(r) : [],
      mode: r.mode || '',
      lengthRows: Array.isArray(r.lengthRows)
        ? r.lengthRows.map(row => Object.assign({}, row, {
            len: Math.round(parseArithmeticExpression(row && row.len) ?? 0),
            kg: spec.key === 'locThanh'
              ? parseX1MatrixValue(row && row.kg)
              : (Number(row && row.kg) || 0)
          })).filter(row => row.len > 0 && row.kg > 0)
        : null,
      matrixRows: (() => {
        if (r.mode === 'bo-xo') {
          const rawRows = (Array.isArray(r.matrixRows) ? r.matrixRows : []).map(row => ({
            width: Number(row && row.width) || 0,
            len: Math.round(parseArithmeticExpression(row && row.len) ?? 0),
            weights: {
              bo: parseX1MatrixValue(row && row.weights && row.weights.bo),
              loai: parseX1MatrixValue(row && row.weights && row.weights.loai)
            }
          })).filter(row => row.width > 0 && row.len > 0 &&
            (row.weights.bo > 0 || row.weights.loai > 0));
          return rawRows.length ? rawRows : null;
        }
        const nn = x1LtNormMatrixRows(Array.isArray(r.matrixRows) ? r.matrixRows : []);
        return nn.length ? nn : null;
      })(),
      matrixUnit: Array.isArray(r.matrixRows) && r.matrixRows.length
        ? (r.matrixRows.every(row => row.weights) ? 'kg' : 'count') : '',
      sourceLots: ltSourceSummary ? ltSourceSummary.sourceLots : [],
      lotAllocations: ltSourceSummary ? ltSourceSummary.allocations : [],
      qtyLoss: Number.isFinite(Number(r.qtyLoss)) ? Number(r.qtyLoss)
        : Math.max(0, parseX1MatrixValue(r.qtyIn) - parseX1MatrixValue(r.qtyOk) - parseX1MatrixValue(r.qtyLoai)),
      lossType: r.lossType || '',
      lossNote: r.lossNote || '',
      srcRoute: ltSourceSummary ? ltSourceSummary.srcRoute : (sourceGroup && spec.sourceRouteOf
        ? spec.sourceRouteOf(r, sourceGroup)
        : (r.srcRoute || (viaAlt ? (spec.altSrcRoute || `${spec.altSrcName} — bỏ qua ${spec.srcName}`) : spec.srcName))),
      srcRest: src ? x1ChainRemainingOf(spec, src, null) : 0,
      qtyIn: spec.key === 'locThanh' ? parseX1MatrixValue(r.qtyIn) : (Number(r.qtyIn) || 0),
      qtyOk: spec.key === 'locThanh' ? parseX1MatrixValue(r.qtyOk) : (Number(r.qtyOk) || 0),
      qtyLoai: spec.key === 'locThanh' ? parseX1MatrixValue(r.qtyLoai) : (Number(r.qtyLoai) || 0),
      ratio: spec.key === 'locThanh' ? null :
        ((Array.isArray(r.matrixRows) && r.matrixRows.some(row => !row.weights)) ||
          (Number(r.qtyIn) || 0) <= 0 ? null
          : ((Number(r.qtyOk) || 0) / (Number(r.qtyIn) || 0)) * 100),
      note: r.note || '',
      workerRows: x1WorkerRows(r, live),
      workHours: hours ? hours.hc + hours.tc : (Number(r.workHours) || 0),
      workHoursHC: hours ? hours.hc : (r.workHoursHC != null ? Number(r.workHoursHC) : null),
      workHoursTC: hours ? hours.tc : (r.workHoursTC != null ? Number(r.workHoursTC) : null)
    };
  }

  function x1LocThanhOutputQtyOf(r) {
    if (!r) return 0;
    const okRaw = r.qtyOk;
    const loaiRaw = r.qtyLoai;
    const hasOk = okRaw != null && String(okRaw).trim() !== '';
    const hasLoai = loaiRaw != null && String(loaiRaw).trim() !== '';
    if (hasOk || hasLoai) {
      const ok = hasOk ? parseX1MatrixValue(okRaw) : 0;
      const loai = hasLoai ? parseX1MatrixValue(loaiRaw) : 0;
      const explicit = Math.max(0,
        (Number.isFinite(Number(ok)) ? Number(ok) : 0) +
        (Number.isFinite(Number(loai)) ? Number(loai) : 0));
      if (explicit > 0) return explicit;
    }

    if (Array.isArray(r.matrixRows)) {
      let kg = 0;
      r.matrixRows.forEach(row => {
        if (!row || !row.weights || typeof row.weights !== 'object') return;
        Object.values(row.weights).forEach(value => {
          const parsed = parseX1MatrixValue(value);
          if (Number.isFinite(Number(parsed))) kg += Number(parsed);
        });
      });
      if (kg > 0) return kg;
    }

    if (Array.isArray(r.lengthRows)) {
      let kg = 0;
      r.lengthRows.forEach(row => {
        const parsed = parseX1MatrixValue(row && row.kg);
        if (Number.isFinite(Number(parsed))) kg += Number(parsed);
      });
      if (kg > 0) return kg;
    }
    return 0;
  }

  // ─── FORM: đổ nguồn + ô tự tính ─────────────────────────────────
  function fillX1ChainOptions(spec) {
    const sel = document.getElementById(x1Id(spec, 'src'));
    if (!sel) return;
    const editId = state[spec.editKey] || null;
    const g = x1ChainSrcGroups(spec, editId);
    const optOf = (s, isAlt) => {
      const rest = x1ChainRemainingOf(spec, s, editId);
      const nm = x1SrcTypeOf(s) || 'Vầu/nứa';
      const supplier = x1SrcSupplierOf(s) || '—';
      const route = s.route || (isAlt
        ? (spec.altSrcRoute || `${spec.altSrcName} (bỏ qua ${spec.srcName})`)
        : spec.srcName);
      const lotCode = x1TraceLotCodeOf(s) || s.lotCode || '';
      const groupedOutput = spec.key === 'bo' && Array.isArray(s.sources)
        ? s.sources.reduce((sum, source) => sum + Math.max(0, Number(source.outputQty) || 0), 0)
        : null;
      const initial = spec.key === 'bo' && Array.isArray(s.sources)
        ? x1BoSourceOriginalInputOf(s) ?? groupedOutput
        : null;
      const sourceInput = spec.key === 'locThanh'
        ? x1BoSaySinhInputOf(s) : Number(s.qtyIn);
      const sourceInputLabel = sourceInput != null && Number.isFinite(Number(sourceInput))
        ? `${fmtKg(Number(sourceInput))} kg` : 'chưa có dữ liệu';
      const stock = spec.key === 'bo'
        ? `Tồn ${fmtKg(rest)}/${fmtKg(initial)} kg`
        : spec.key === 'locThanh'
          ? `Tổng đầu vào Sấy Sinh cả lô ${sourceInputLabel}`
          : `Tồn ${fmtKg(rest)} kg`;
      const label = spec.key === 'locThanh'
        ? `${lotCode ? `[${escapeHTML(lotCode)}]` : 'Lô Bổ'} · ${formatDateDDMMYY(s.date)} · NCC ${escapeHTML(supplier)} · ${escapeHTML(nm)} · ${stock}`
        : `${lotCode ? `[${escapeHTML(lotCode)}]` : '—'} · NCC ${escapeHTML(supplier)} · ${escapeHTML(nm)} · ${escapeHTML(route)} ${formatDateDDMMYY(s.date)} · ${stock}`;
      return `<option value="${escapeHTML(s.id)}">${escapeHTML(label)}</option>`;
    };
    const total = g.base.length + g.alt.length;
    let html = '';
    if (!total) {
      html = spec.srcEmptyNote
        ? `<option value="">${escapeHTML(spec.srcEmptyNote)}</option>`
        : `<option value="">— Hết lượt ${escapeHTML(spec.srcName)} chờ ${escapeHTML(spec.title.toLowerCase())} —</option>`;
    } else if (spec.sourceGroups) {
      html = `<optgroup label="${escapeHTML(spec.sourceGroupHeading || spec.srcName)}">${g.base.map(s => optOf(s, false)).join('')}</optgroup>`;
    } else {
      // Nguồn legacy có 2 nhánh → chia <optgroup>; các thẻ khác giữ danh sách phẳng.
      html =
        (g.base.length
          ? (spec.altSrcField ? `<optgroup label="Từ ${escapeHTML(spec.srcName)}">` : '')
            + g.base.map(s => optOf(s, false)).join('')
            + (spec.altSrcField ? '</optgroup>' : '')
          : '')
        + (g.alt.length
            ? `<optgroup label="${escapeHTML(spec.altSrcGroupLabel || `Từ ${spec.altSrcName} — bỏ qua ${spec.srcName}`)}">` + g.alt.map(s => optOf(s, true)).join('') + '</optgroup>'
            : '');
    }
    setX2SelectOptions(sel, html);   // giữ nguồn đang chọn khi thẻ được vẽ lại
    if (spec.key === 'locThanh') {
      x1LtRenderSourceOptions(g.base, editId);
      if (ltSelectedLots[0]) sel.value = ltSelectedLots[0].sourceId;
      else if (!sel.value) {
        const first = g.base[0];
        if (first) sel.value = first.id;
      }
    } else if (!sel.value) {
      // Chưa chọn gì → chọn option đầu (đúng hành vi trình duyệt sau khi gán innerHTML)
      const first = g.base[0] || g.alt[0];
      if (first) sel.value = first.id;
    }
    // Ô "Đem xử lý": chỉ tự điền khi ĐANG TRỐNG — vẽ lại thẻ không xoá số đã nhập
    const inEl = document.getElementById(x1Id(spec, 'in'));
    x1ChainSyncLinked(spec, !inEl || String(inEl.value == null ? '' : inEl.value).trim() === '');
  }
  function x1ChainSyncLinked(spec, autoFill) {
    const sel = document.getElementById(x1Id(spec, 'src'));
    const src = x1ChainFindSrc(spec, sel ? sel.value : '');
    const rest = src ? x1ChainRemainingOf(spec, src, state[spec.editKey] || null) : 0;
    const dateEl = document.getElementById(x1Id(spec, 'date'));
    if (spec.key === 'bo') {
      if (autoFill && !state[spec.editKey] && dateEl) {
        const validSrcDate = src ? x1ValidIsoDate(src.date) : '';
        dateEl.value = validSrcDate;
      }
    } else if (spec.key === 'locOng' && autoFill && dateEl && src && src.date) {
      dateEl.value = src.date;
    } else if (autoFill && dateEl && !dateEl.value && src && src.date) {
      dateEl.value = src.date;
    }
    const inEl = document.getElementById(x1Id(spec, 'in'));
    if (autoFill && inEl && rest > 0) {
      const autoFillQty = spec.autoFillQty ? spec.autoFillQty(rest) : Math.round(rest);
      inEl.value = String(autoFillQty);
    }
    x1ChainCalc(spec);
  }
  function x1ChainCalc(spec) {
    const box = document.getElementById(x1Id(spec, 'calc'));
    if (!box) return;
    const val = id => spec.key === 'locThanh'
      ? parseX1MatrixValue((document.getElementById(id) || {}).value)
      : Number((document.getElementById(id) || {}).value) || 0;
    let qtyIn  = val(x1Id(spec, 'in'));
    const sel = document.getElementById(x1Id(spec, 'src'));
    const src = x1ChainFindSrc(spec, sel ? sel.value : '');
    const rest = src ? x1ChainRemainingOf(spec, src, state[spec.editKey] || null) : 0;
    if (spec.key === 'locThanh') {
      const sourceData = x1LtUpdateInputTotal();
      qtyIn = sourceData.qtyIn;
      if ((x1LocThanhModeOf() === 'loc-thanh' || x1LocThanhModeOf() === 'bo-xo') && ltMatrixUi) {
        x1LtRefreshRowTotals();
        const m = x1LtMatrixRead();
        const isKg = !m || m.unit === 'kg';
        const total = m ? m.total : 0;
        const boXo = x1LocThanhModeOf() === 'bo-xo';
        const totalLabel = isKg ? `${fmtKg(qtyIn)} kg` : `${qtyIn} SL`;
        box.innerHTML = `
          <strong class="x1-lt-calc-primary">${isKg ? (boXo ? 'Tổng khối lượng bó xô theo bản rộng × kích thước' : 'Tổng khối lượng theo bản rộng × kích thước') : 'Tổng số lượng dữ liệu cũ'}:
            ${isKg ? `${fmtKg(total)} kg` : total}</strong>
          <details class="x1-lt-reference"><summary>Đối chiếu đầu vào</summary><div class="x1-lt-reference-body">
            <div>${sourceData.allocations.length} lô · Tổng đầu ra ghi nhận ${totalLabel}</div>
            <div>${boXo ? 'KL Bó' : 'Đạt'} ${isKg ? `${fmtKg(m ? m.ok : 0)} kg` : `${m ? m.ok : 0} SL`} · ${boXo ? 'KL Loại' : 'Loại'} ${isKg ? `${fmtKg(m ? m.loai : 0)} kg` : `${m ? m.loai : 0} SL`}</div>
          </div></details>`;
        return;
      }
      if (x1LocThanhModeOf() === 'loc-thanh') {
        const rows = x1LocThanhReadLengthRows();
        const total = rows.reduce((sum, row) => sum + row.kg, 0);
        box.innerHTML = `
          <strong class="x1-lt-calc-primary">Tổng khối lượng theo kích thước: ${fmtKg(total)} kg</strong>
          <details class="x1-lt-reference"><summary>Đối chiếu đầu vào</summary><div class="x1-lt-reference-body">
            <div>${sourceData.allocations.length} lô · Tổng đầu ra ghi nhận ${fmtKg(qtyIn)} kg</div>
          </div></details>`;
        return;
      }
      const qtyOk = val(x1Id(spec, 'ok'));
      const qtyLoai = val(x1Id(spec, 'loai'));
      const outputSum = qtyOk + qtyLoai;
      box.innerHTML = `
        <span>Nguồn: <strong>${sourceData.allocations.length} lô</strong></span>
        <span>Tổng đầu ra: <strong style="color:#16a34a;">${fmtKg(outputSum)} kg</strong></span>`;
      return;
    }
    // Ma trận mới theo kg; ma trận lưu từ phiên bản cũ vẫn hiển thị theo số lượng.
    if (spec.key === 'locThanh' && ltMatrixUi) {
      x1LtRefreshRowTotals();
      const m = x1LtMatrixRead();
      const isKg = !m || m.unit === 'kg';
      const total = m ? m.total : 0;
      const boXo = x1LocThanhModeOf() === 'bo-xo';
      box.innerHTML = `
        <span>Còn lại của nguồn: <strong>${fmtKg(rest)} kg</strong></span>
        <span>Đem lọc: <strong style="color:${qtyIn > rest + 1e-9 ? '#dc2626' : 'inherit'};">${fmtKg(qtyIn)} kg</strong></span>
        <span>${isKg ? 'Tổng khối lượng' : 'Tổng số lượng cũ'}: <strong>${isKg ? `${fmtKg(total)} kg` : total}</strong></span>
        <span>${boXo ? 'KL Bó' : 'Đạt'}: <strong style="color:#16a34a;">${isKg ? `${fmtKg(m ? m.ok : 0)} kg` : (m ? m.ok : 0)}</strong> · ${boXo ? 'KL Loại' : 'Loại'}: <strong style="color:#dc2626;">${isKg ? `${fmtKg(m ? m.loai : 0)} kg` : (m ? m.loai : 0)}</strong></span>
        ${isKg && total > qtyIn + 1e-9 ? '<span style="color:#dc2626;">Tổng khối lượng vượt KL đem lọc</span>' : ''}`;
      return;
    }
    if (spec.key === 'bo') {
      box.innerHTML = `
        <span>Tồn của lô: <strong>${fmtKg(rest)} kg</strong></span>
        <span>Đem bổ: <strong style="color:${qtyIn > rest + 1e-9 ? '#dc2626' : 'inherit'};">${fmtKg(qtyIn)} kg</strong></span>
        <span>Đạt tự tính: <strong style="color:#16a34a;">${fmtKg(qtyIn)} kg</strong> · Loại: <strong>0 kg</strong></span>`;
      return;
    }
    const qtyOk  = val(x1Id(spec, 'ok'));
    const qtyLoai = val(x1Id(spec, 'loai'));
    const bad = qtyIn > rest + 1e-9 || qtyOk + qtyLoai > qtyIn + 1e-9;
    const ratio = qtyIn > 0 ? (qtyOk / qtyIn) * 100 : null;
    box.innerHTML = `
      <span>Còn lại của nguồn: <strong>${fmtKg(rest)} kg</strong></span>
      <span>Đem xử lý: <strong style="color:${qtyIn > rest + 1e-9 ? '#dc2626' : 'inherit'};">${fmtKg(qtyIn)} kg</strong></span>
      <span>Đạt + Loại: <strong style="color:${qtyOk + qtyLoai > qtyIn + 1e-9 ? '#dc2626' : 'inherit'};">${fmtKg(qtyOk + qtyLoai)} / ${fmtKg(qtyIn)} kg</strong></span>
      <span>Tỷ lệ đạt: <strong style="color:${bad ? '#dc2626' : '#0f766e'};">${ratio == null ? '—' : fmtRatio(ratio) + '%'}</strong></span>`;
  }
  function handleX1ChainSubmit(spec, e) {
    e.preventDefault();
    if (!requireEditPermission()) return;
    if (spec.key === 'locThanh') finalizeX1LocThanhExpressionInputs();
    const ltSourceData = spec.key === 'locThanh' ? x1LtUpdateInputTotal() : null;
    const sel = document.getElementById(x1Id(spec, 'src'));
    const srcId = sel ? sel.value : '';
    let src = x1ChainFindSrc(spec, srcId);
    if (!src && ltSourceData && ltSourceData.allocations.length) {
      src = (state.xuong1BoRecords || []).find(r => r.id === ltSourceData.allocations[0].sourceId) || null;
    }
    const viaAlt = x1ChainIsAltSrc(spec, src);
    if (!src) { showToast(`Chưa chọn nguồn (${spec.srcName})!`, 'error'); return; }
    const dateEl = document.getElementById(x1Id(spec, 'date'));
    const dateVal = (dateEl && dateEl.value) || '';
    if (!dateVal) { showToast(`Ngày ${spec.title.toLowerCase()} không được để trống!`, 'error'); return; }
    const val = id => spec.key === 'locThanh'
      ? parseX1MatrixValue((document.getElementById(id) || {}).value)
      : Number((document.getElementById(id) || {}).value) || 0;
    const qtyIn = ltSourceData ? ltSourceData.qtyIn : val(x1Id(spec, 'in'));
    const qtyOk = spec.key === 'bo' ? qtyIn : val(x1Id(spec, 'ok'));
    const qtyLoai = spec.key === 'bo' ? 0 : val(x1Id(spec, 'loai'));
    const editId = state[spec.editKey] || null;
    const existing = (state[spec.stateKey] || []).find(r => r.id === editId);
    const locThanhStatusChanges = spec.key === 'locThanh'
      ? ltSourceData.allocations.map(allocation => {
        const source = (state.xuong1BoRecords || []).find(r => r.id === allocation.sourceId);
        return source ? { source, done: !!allocation.done } : null;
      }).filter(change => change && change.done !== x1LocThanhLotDoneOf(change.source))
      : [];
    if (spec.key === 'locThanh' && qtyIn <= 0 && locThanhStatusChanges.length) {
      const closes = locThanhStatusChanges.filter(change => change.done)
        .map(change => x1TraceLotCodeOf(change.source) || change.source.lotCode || change.source.id);
      const reopens = locThanhStatusChanges.filter(change => !change.done)
        .map(change => x1TraceLotCodeOf(change.source) || change.source.lotCode || change.source.id);
      const changesText = [
        ...closes.map(code => `Đóng: ${code}`),
        ...reopens.map(code => `Mở lại: ${code}`)
      ];
      if (!confirm(`XÁC NHẬN CẬP NHẬT TRẠNG THÁI TỪNG LÔ?\n\n${changesText.join('\n')}\n\nKhông tạo lượt sản xuất khi tổng đầu ra bằng 0.`)) {
        showToast('Đã hủy thay đổi trạng thái lô.', 'info');
        return;
      }
      for (const change of locThanhStatusChanges) {
        if (!x1LocThanhMarkLotDone(change.source.id, change.done)) {
          showToast(`Không thể cập nhật trạng thái lô ${change.source.lotCode || change.source.id}.`, 'error');
          return;
        }
      }
      resetX1ChainForm(spec);
      renderX1ChainCard(spec);
      showToast(`Đã cập nhật trạng thái ${locThanhStatusChanges.length} lô.`, 'success');
      return;
    }
    if (spec.key === 'locThanh' && !editId && qtyIn > 0) {
      const stillClosed = ltSourceData.allocations.filter(allocation => {
        const source = (state.xuong1BoRecords || []).find(r => r.id === allocation.sourceId);
        return source && x1LocThanhLotDoneOf(source) && allocation.done;
      });
      if (stillClosed.length) {
        const names = stillClosed.map(allocation => {
          const source = (state.xuong1BoRecords || []).find(r => r.id === allocation.sourceId);
          return source ? (x1TraceLotCodeOf(source) || source.lotCode || source.id) : '';
        }).filter(Boolean);
        showToast(`Lô đang đóng: ${names.join(' · ')}. Bỏ tích “Đã xong” ở từng lô cần mở lại trước khi ghi lượt mới.`, 'error');
        return;
      }
    }
    if (qtyIn <= 0) {
      showToast(spec.key === 'locThanh' ? 'Tổng đầu ra phải lớn hơn 0!' : `${spec.inLabel} phải lớn hơn 0!`, 'error');
      return;
    }
    if (qtyIn < 0 || qtyOk < 0 || qtyLoai < 0) { showToast('Các khối lượng phải là số không âm!', 'error'); return; }
    const ltMatrixMode = spec.key === 'locThanh' && ltMatrixUi &&
      (x1LocThanhModeOf() === 'loc-thanh' || x1LocThanhModeOf() === 'bo-xo');
    let ltMatrixData = null;
    if (ltMatrixMode) {
      ltMatrixData = x1LtMatrixRead();
      if (!ltMatrixData) {
        if (ltMatrixLegacyUi) {
          showToast('Ma trận lọc thanh cũ trống — nhập ít nhất một số lượng!', 'error');
          return;
        }
        if (x1LocThanhModeOf() === 'bo-xo' && existing && existing.mode === 'bo-xo' &&
            (!Array.isArray(existing.matrixRows) || !existing.matrixRows.length)) {
          const legacyOk = parseX1MatrixValue(existing.qtyOk);
          const legacyLoai = parseX1MatrixValue(existing.qtyLoai);
          ltMatrixData = { unit: 'kg', rows: [], ok: legacyOk, loai: legacyLoai, total: legacyOk + legacyLoai };
        } else {
          ltMatrixData = { unit: 'kg', rows: [], ok: 0, loai: 0, total: 0 };
        }
      }
      if (x1LocThanhModeOf() === 'bo-xo' && ltMatrixData.rows.length === 0 &&
          ltMatrixData.total <= 0) {
        showToast('Bó xô cần nhập ít nhất KL Bó hoặc KL Loại theo kích thước/bản rộng!', 'error');
        return;
      }
    }
    if (spec.key !== 'locThanh' && !ltMatrixMode && qtyOk + qtyLoai > qtyIn + 1e-9) {
      showToast(`${spec.okLabel} (${fmtKg(qtyOk)}) + ${spec.loaiLabel} (${fmtKg(qtyLoai)}) vượt ${spec.inLabel} (${fmtKg(qtyIn)}) — kiểm tra lại!`, 'error');
      return;
    }
    const rest = x1ChainRemainingOf(spec, src, editId);
    let locThanhAllocations = null;
    if (spec.key === 'locThanh') {
      const allocations = ltSourceData.allocations;
      if (!allocations.length) {
        showToast('Thêm ít nhất một lô Bổ vào lượt Lọc Thanh/Bó Xô!', 'error');
        return;
      }
      const sourceIds = new Set();
      locThanhAllocations = [];
      for (const allocation of allocations) {
        const source = (state.xuong1BoRecords || []).find(r => r.id === allocation.sourceId);
        if (!source || sourceIds.has(source.id)) {
          showToast('Lô nguồn không hợp lệ hoặc bị chọn trùng; hãy kiểm tra lại danh sách lô.', 'error');
          return;
        }
        sourceIds.add(source.id);
        locThanhAllocations.push({
          sourceId: source.id,
          lotCode: x1TraceLotCodeOf(source) || source.lotCode || '',
          sourceDate: source.date || '',
          srcType: x1SrcTypeOf(source),
          supplier: x1SrcSupplierOf(source),
          qtyDryAvailable: allocation.qtyDryAvailable,
          qtyIn: 0, dryAdjustment: allocation.dryAdjustment,
          dryAdjustmentReason: allocation.dryAdjustmentReason || '',
          legacy: false, sourceKind: 'bo'
        });
      }
    }
    if (spec.key !== 'locThanh' && qtyIn > rest + 1e-9) {
      showToast(`${spec.inLabel} (${fmtKg(qtyIn)} kg) vượt phần còn lại của nguồn (${fmtKg(rest)} kg) — kiểm tra lại!`, 'error');
      return;
    }
    const sourceAllocations = spec.sourceAllocationsOf
      ? spec.sourceAllocationsOf(src, qtyIn, editId) : null;
    if (spec.sourceAllocationsOf && !sourceAllocations) {
      showToast(`${spec.inLabel} vượt tồn theo lô; vui lòng kiểm tra lại nguồn!`, 'error');
      return;
    }
    const noteEl = document.getElementById(x1Id(spec, 'note'));
    const note = noteEl ? (noteEl.value || '').trim()
      : ((spec.key === 'bo' || spec.key === 'locThanh') && existing ? existing.note || '' : '');
    const snap = x1Snapshot(dateVal, hrX1AssignmentsAt(dateVal, spec.posMatch));
    const payload = {
      date: dateVal, qtyIn, qtyOk, qtyLoai,
      srcType: x1SrcTypeOf(src), srcSupplier: x1SrcSupplierOf(src), srcDate: src.date || '',
      lotCode: x1TraceLotCodeOf(src) || (src && src.lotCode) || '',
      worker: snap.names, workTime: snap.timeStr,
      workHours: snap.hours, workHoursHC: snap.hc, workHoursTC: snap.tc,
      note,
      ...(spec.sourceRouteOf ? { srcRoute: spec.sourceRouteOf({ boSourceGroupId: src.id }, src) } : {})
    };
    if (spec.sourceAllocationsOf) {
      payload[spec.sourceGroupIdField] = src.id;
      payload[spec.sourceAllocationsField] = sourceAllocations;
      payload[spec.srcField] = '';
      if (spec.altSrcField) payload[spec.altSrcField] = '';
    } else if (spec.altSrcField) {
      payload[spec.srcField] = viaAlt ? '' : srcId;
      payload[spec.altSrcField] = viaAlt ? srcId : '';
    } else {
      payload[spec.srcField] = srcId;
    }
    // Lọc Thanh mới lưu ma trận bản rộng × chiều dài theo kg; dữ liệu cũ giữ nguyên schema.
    if (spec.key === 'locThanh') {
      const mode = x1LocThanhModeOf();
      payload.mode = mode;
      payload.boId = locThanhAllocations[0].sourceId;
      payload.phoiSayId = '';
      payload.lotAllocations = locThanhAllocations;
      if (ltMatrixMode) {
        payload.entryTickets = x1LtTicketExport();
        payload.lengths = [...new Set(payload.entryTickets.flatMap(ticket =>
          (Array.isArray(ticket.lengths) ? ticket.lengths : [ticket.length])
            .map(length => Math.round(Number(length) || 0))
            .filter(length => length > 0)))]
          .sort((a, b) => a - b);
      }
      let outputTotal = null;
      if (mode === 'loc-thanh' && ltMatrixMode && ltMatrixData) {
        payload.matrixRows = ltMatrixData.rows;
        payload.lengthRows = null;
        payload.qtyOk = ltMatrixData.ok;
        payload.qtyLoai = ltMatrixData.loai;
        outputTotal = ltMatrixData.unit === 'kg' ? ltMatrixData.total : null;
      } else if (mode === 'loc-thanh') {
        const rows = x1LocThanhReadLengthRows();
        if (!rows.length) { showToast('Ở chế độ Lọc thanh cần ít nhất 1 dòng (chiều dài + KL > 0)!', 'error'); return; }
        const sumKg = rows.reduce((s, r) => s + r.kg, 0);
        if (sumKg > qtyIn + 1e-9) {
          showToast(`Tổng KL các chiều dài (${fmtKg(sumKg)} kg) vượt KL đem lọc (${fmtKg(qtyIn)} kg)!`, 'error');
          return;
        }
        payload.lengthRows = rows;
        payload.qtyOk = sumKg; // KL thành phẩm = tổng các dòng chiều dài
        payload.matrixRows = null;
        outputTotal = sumKg;
      } else if (mode === 'bo-xo' && ltMatrixMode && ltMatrixData) {
        payload.matrixRows = ltMatrixData.rows.length ? ltMatrixData.rows : null;
        payload.lengthRows = null;
        payload.qtyOk = ltMatrixData.ok;
        payload.qtyLoai = ltMatrixData.loai;
        outputTotal = ltMatrixData.total;
      } else {
        payload.lengthRows = null;
        payload.matrixRows = null;
        outputTotal = qtyOk + qtyLoai;
      }
      if (outputTotal != null) {
        const loss = qtyIn - outputTotal;
        if (loss < -1e-9) {
          showToast('Tổng đầu ra vượt khối lượng đem lọc; hãy kiểm tra lại ma trận hoặc khối lượng đạt/loại.', 'error');
          return;
        }
        payload.qtyLoss = Math.max(0, loss);
        payload.lossType = existing && existing.lossType || '';
        payload.lossNote = existing && existing.lossNote || '';
      } else {
        payload.qtyLoss = Number(existing && existing.qtyLoss) || 0;
        payload.lossType = existing && existing.lossType || '';
        payload.lossNote = existing && existing.lossNote || '';
      }
      payload.lengths = mode === 'loc-thanh' ? x1LocThanhLengthsForForm() : [];
    }
    if (spec.key === 'locThanh') {
      const closeStates = locThanhStatusChanges.map(change => ({
        source: change.source,
        progress: x1LocThanhLotProgressOf(change.source, editId)
      }));
      const closeTargetIds = locThanhStatusChanges.filter(change => change.done)
        .map(change => change.source.id);
      const reopenTargetIds = locThanhStatusChanges.filter(change => !change.done)
        .map(change => change.source.id);
      if (closeTargetIds.length) {
        const parts = closeStates.filter(item => closeTargetIds.includes(item.source.id)).map(item => {
          const source = item.source;
          const code = x1TraceLotCodeOf(source) || source.lotCode || "Lô Bổ";
          const nominal = item.progress.nominalKg == null ? "danh định Sấy Sinh chưa có dữ liệu" : `danh định ${fmtKg(item.progress.nominalKg)} kg`;
          const payloadIsLegacyCount = Array.isArray(payload.matrixRows) && payload.matrixRows.length &&
            payload.matrixRows.some(row => row && !row.weights);
          const addThisSession = !payloadIsLegacyCount && locThanhAllocations.length === 1 && locThanhAllocations[0].sourceId === source.id
            ? parseX1MatrixValue(payload.qtyOk) : 0;
          const projected = item.progress.finishedKg + addThisSession;
          const hasUnallocatedMixedOutput = item.progress.mixedFinishedKg > 1e-9 || locThanhAllocations.length > 1;
          const ratio = !payloadIsLegacyCount && !item.progress.hasUnquantifiableOutput && !hasUnallocatedMixedOutput && item.progress.nominalKg != null && item.progress.nominalKg > 0
            ? (projected / item.progress.nominalKg) * 100 : null;
          return `${code}: ${nominal}; thành phẩm cộng dồn sau lượt này ${fmtKg(projected)} kg${ratio == null ? "" : `; tỷ lệ sau đóng ${fmtRatio(ratio)}%`}${locThanhAllocations.length > 1 ? "; lượt này gom hỗn hợp, không phân bổ sản lượng theo lô" : ""}`;
        });
        if (!confirm(`XÁC NHẬN ĐÓNG LÔ SAU LƯỢT LỌC THANH/BÓ XÔ NÀY?

${parts.join("\n")}

Tỷ lệ danh định chỉ hiện sau xác nhận đóng.
Không tạo tỷ lệ riêng cho lượt hiện tại và không phân bổ chính xác lượt gom hỗn hợp.`)) {
          showToast("Đã hủy đóng lô — lượt chưa được lưu.", "info");
          return;
        }
      }
      if (reopenTargetIds.length) {
        const reopenParts = reopenTargetIds.map(sourceId => {
          const source = (state.xuong1BoRecords || []).find(r => r.id === sourceId);
          return source ? (x1TraceLotCodeOf(source) || source.lotCode || "Lô Bổ") : "";
        }).filter(Boolean);
        if (!confirm(`Lô đã chọn ĐANG ĐÓNG.

Bấm OK để MỞ LẠI lô: ${reopenParts.join(" · ")} và cho phép lọc/bó tiếp — hoặc Hủy để giữ trạng thái đã đóng.`)) {
          showToast("Đã hủy — giữ nguyên trạng thái đã đóng.", "info");
          return;
        }
      }
      const closeAfterSave = closeTargetIds.length > 0;
      const reopenAfterSave = reopenTargetIds.length > 0;
      const list = state[spec.stateKey] || (state[spec.stateKey] = []);
      if (editId) {
        const rec = list.find(r => r.id === editId);
        if (!rec) { showToast("Không tìm thấy lượt cần sửa!", "error"); return; }
        Object.assign(rec, payload, { updatedAt: new Date().toISOString() });
        saveX1Chain(spec);
        closeTargetIds.forEach(sourceId => x1LocThanhMarkLotDone(sourceId, true));
        reopenTargetIds.forEach(sourceId => x1LocThanhMarkLotDone(sourceId, false));
        showToast(closeAfterSave ? `Đã cập nhật lượt và đóng lô ${spec.title}!` : reopenAfterSave ? `Đã cập nhật lượt và mở lại lô ${spec.title}!` : `Đã cập nhật lượt ${spec.title}!`, "success");
      } else {
        list.push({
          id: `${spec.idPfx}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          ...payload,
          createdAt: new Date().toISOString()
        });
        saveX1Chain(spec);
        closeTargetIds.forEach(sourceId => x1LocThanhMarkLotDone(sourceId, true));
        reopenTargetIds.forEach(sourceId => x1LocThanhMarkLotDone(sourceId, false));
        showToast(closeAfterSave ? `Đã ghi lượt và đóng lô ${spec.title}!` : reopenAfterSave ? `Đã ghi lượt và mở lại lô ${spec.title}!` : `Đã ghi lượt ${spec.title}!`, "success");
      }
      resetX1ChainForm(spec);
      renderX1ChainCard(spec);
      return;
    }

    const list = state[spec.stateKey] || (state[spec.stateKey] = []);
    if (editId) {
      const rec = list.find(r => r.id === editId);
      if (!rec) { showToast('Không tìm thấy lượt cần sửa!', 'error'); return; }
      Object.assign(rec, payload, { updatedAt: new Date().toISOString() });
      saveX1Chain(spec);
      showToast(`Đã cập nhật lượt ${spec.title}!`, 'success');
    } else {
      list.push({
        id: `${spec.idPfx}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        ...payload,
        createdAt: new Date().toISOString()
      });
      saveX1Chain(spec);
      showToast(`Đã ghi lượt ${spec.title}!`, 'success');
    }
    resetX1ChainForm(spec);
    renderX1ChainCard(spec);
  }

  function deleteX1Chain(spec, id) {
    if (!requireEditPermission()) return;
    const rec = (state[spec.stateKey] || []).find(r => r.id === id);
    if (!rec) return;
    // Cảnh báo nếu công đoạn TIẾP THEO đang link lượt này (mất link nguồn)
    // — kiểm tra CẢ 2 trường link (thẻ Bổ nhận cả Cắt Mắt lẫn Lọc Ống thẳng)
    const nextTitles = X1_CHAIN_SPECS
      .filter(s => [s.srcField, s.altSrcField].filter(Boolean)
        .some(f => (state[s.stateKey] || []).some(r => r[f] === id)) ||
        (s.key === 'locThanh' && (state[s.stateKey] || []).some(r =>
          x1LocThanhAllocationsOfRecord(r).some(allocation => allocation.sourceId === id))))
      .map(s => s.title);
    const warn = nextTitles.length ? `\nLưu ý: có lượt ${nextTitles.join(', ')} đang link lượt này (số liệu vẫn giữ, nhưng mất link nguồn).` : '';
    if (!confirm(`Xóa lượt ${spec.title} ngày ${formatDateDDMMYY(rec.date)}?${warn}`)) return;
    trackDeleted(spec.stateKey, id);
    state[spec.stateKey] = (state[spec.stateKey] || []).filter(r => r.id !== id);
    if (state[spec.editKey] === id) resetX1ChainForm(spec);
    saveX1Chain(spec);
    renderX1ChainCard(spec);
    showToast(`Đã xóa lượt ${spec.title}!`, 'success');
  }

  function renderX1ChainCard(spec) {
    fillX1ChainOptions(spec);
    renderX1ChainStockBar(spec);
    renderX1ChainStats(spec);
    renderX1ChainTable(spec);
    syncX1EditBanner(spec);
    if (spec.key === 'locThanh') syncX1LocThanhMode();
    updateXuong2CardCounts();
  }
  function renderX1ChainStockBar(spec) {
    const bar = document.getElementById(x1Id(spec, 'stock-bar'));
    if (!bar) return;
    const pend = x1ChainPending(spec);
    const total = pend.reduce((s, x) => s + x1ChainRemainingOf(spec, x, null), 0);
    // Nhãn tồn phản ánh đúng nguồn đang chờ công đoạn.
    const srcLabel = spec.sourceLabel || (spec.altSrcName ? `${spec.srcName} / ${spec.altSrcName}` : spec.srcName);
    bar.innerHTML = pend.length
      ? `<span class="x2-stock-title" title="Tổng phần đã làm ở ${escapeHTML(srcLabel)} CHƯA làm ${escapeHTML(spec.title.toLowerCase())}"><i data-lucide="boxes"></i> Tồn chờ ${escapeHTML(spec.title.toLowerCase())}: <strong>${pend.length} lượt · ${fmtKg(total)} kg</strong></span>`
      : `<span class="x2-stock-title"><i data-lucide="check-circle-2"></i> Tồn chờ ${escapeHTML(spec.title.toLowerCase())}: <strong>Hết tồn</strong></span>`;
    initLucide();
  }
  function renderX1ChainStats(spec) {
    const box = document.getElementById(x1Id(spec, 'stats'));
    if (!box) return;
    const disp = (state[spec.stateKey] || []).map(r => x1ChainDisplay(spec, r));
    const totalIn = disp.reduce((s, d) => s + d.qtyIn, 0);
    const totalOk = disp.reduce((s, d) => s + d.qtyOk, 0);
    const pend = x1ChainPending(spec).reduce((s, x) => s + x1ChainRemainingOf(spec, x, null), 0);
    const hasLegacyMatrix = spec.key === 'locThanh' &&
      disp.some(d => (d.matrixRows || []).some(row => !row.weights));
    let ratio = (!hasLegacyMatrix && totalIn > 0) ? (totalOk / totalIn) * 100 : null;
    let closedHasUnallocated = false;
    let closedHasUnquantifiableOutput = false;
    let closedHasMissingNominal = false;
    if (spec.key === 'locThanh') {
      const closedLots = (state.xuong1BoRecords || []).map(bo => x1LocThanhLotProgressOf(bo)).filter(p => p.closed);
      const closedNominalComplete = closedLots.length > 0 &&
        closedLots.every(p => p.nominalKg != null && Number.isFinite(Number(p.nominalKg)) && Number(p.nominalKg) > 0);
      closedHasUnallocated = closedLots.some(p => p.mixedFinishedKg > 1e-9);
      closedHasUnquantifiableOutput = closedLots.some(p => p.hasUnquantifiableOutput === true);
      closedHasMissingNominal = closedLots.some(p => p.nominalKg == null || !(Number(p.nominalKg) > 0));
      const closedNominal = closedLots.reduce((sum, p) => sum + (p.nominalKg != null ? p.nominalKg : 0), 0);
      const closedFinished = closedLots.reduce((sum, p) => sum + p.finishedKg, 0);
      ratio = !closedHasUnallocated && !closedHasUnquantifiableOutput && !closedHasMissingNominal &&
        closedNominalComplete && closedNominal > 0
        ? (closedFinished / closedNominal) * 100 : null;
    }
    box.innerHTML = `
      <div class="material-stat"><span class="material-stat-value">${disp.length}</span><span class="material-stat-label">${escapeHTML(spec.statWord)}</span></div>
      <div class="material-stat"><span class="material-stat-value">${fmtKg(totalIn)}</span><span class="material-stat-label">Tổng ${escapeHTML(spec.inLabel.toLowerCase())} (kg)</span></div>
      <div class="material-stat"><span class="material-stat-value">${fmtKg(totalOk)}</span><span class="material-stat-label">${hasLegacyMatrix ? 'Tổng đạt (kg + SL cũ)' : `Tổng ${escapeHTML(spec.okLabel.toLowerCase())} (kg)`}</span></div>
      <div class="material-stat"><span class="material-stat-value">${ratio == null ? '—' : fmtRatio(ratio) + '%'}</span><span class="material-stat-label">${spec.key === 'locThanh' ? (closedHasUnallocated ? 'Tỷ lệ lô đã chốt · Chưa phân bổ' : (closedHasUnquantifiableOutput ? 'Tỷ lệ lô đã chốt · Dữ liệu cũ SL' : (closedHasMissingNominal ? 'Tỷ lệ lô đã chốt · Thiếu danh định' : 'Tỷ lệ lô đã chốt'))) : 'Tỷ lệ đạt'}</span></div>
      <div class="material-stat"><span class="material-stat-value">${fmtKg(pend)}</span><span class="material-stat-label">Còn chờ (kg)</span></div>`;
  }
  function renderX1ChainTable(spec) {
    const hasLegacyMatrix = spec.key === 'locThanh' &&
      (state[spec.stateKey] || []).some(r => (r.matrixRows || []).some(row => !row.weights));
    x1RenderDayCards({
      boxId: x1Id(spec, 'day-cards'),
      countId: x1Id(spec, 'table-count'),
      records: state[spec.stateKey] || [],
      disp: r => x1ChainDisplay(spec, r),
      qtyOf: r => spec.key === 'locThanh'
        ? x1LocThanhOutputQtyOf(r)
        : (Number(r.qtyIn) || 0),
      incKey: spec.incKey,
      rateKind: spec.rateKind,
      shiftMatchPos: spec.posMatch,
      headName: spec.headName,
      emptyIcon: spec.emptyIcon,
      mobileRowHtml: spec.key === 'locThanh' ? x1LocThanhMobileRecordHtml : null,
      emptyText: `Chưa có lượt ${escapeHTML(spec.title.toLowerCase())} nào.<br>Chọn <strong>${escapeHTML(spec.sourceLabel || (spec.altSrcName ? `${spec.srcName} hoặc ${spec.altSrcName} (bỏ qua ${spec.srcName})` : spec.srcName))}</strong> ở form trên rồi bấm <strong>Lưu Lượt ${escapeHTML(spec.title)}</strong>.`,
      thead: spec.key === 'locThanh'
        ? '<th>Bản rộng · kích thước · khối lượng</th><th>Thông tin tham khảo</th><th class="text-right">Thao tác</th>'
        : `<th>Mã Lô</th><th>Nguồn (${escapeHTML(spec.sourceLabel || (spec.altSrcField ? `${spec.srcName} / ${spec.altSrcName}` : spec.srcName))})</th><th>Nhà cung cấp</th><th>Ngày nguồn</th>
              <th class="text-right">${escapeHTML(spec.inLabel)}</th><th class="text-right">${hasLegacyMatrix ? 'Đạt (kg / SL cũ)' : escapeHTML(spec.okLabel)}</th>
              <th class="text-right">${hasLegacyMatrix ? 'Loại (kg / SL cũ)' : escapeHTML(spec.loaiLabel)}</th><th class="text-right">Tỷ lệ đạt</th>
              <th>Ghi chú</th><th class="text-right">Thao tác</th>`,
      rowHtml: (r, d) => spec.key === 'locThanh'
        ? `<tr class="x2-day-row">
            <td>${x1LtDimensionSummaryHtml(d)}</td>
            <td>${x1LtReferenceHtml(d)}</td>
            <td class="text-right">
              <button class="btn btn-icon btn-outline" title="Sửa" data-x1-edit="${escapeHTML(r.id)}" data-x1-card="${escapeHTML(spec.cardId)}" data-perm="x1"><i data-lucide="pencil"></i></button>
              <button class="btn btn-icon btn-danger" title="Xóa" data-x1-delete="${escapeHTML(r.id)}" data-x1-card="${escapeHTML(spec.cardId)}" data-perm="x1"><i data-lucide="trash-2"></i></button>
            </td>
          </tr>`
        : `<tr class="x2-day-row">
            <td><strong class="x1-ss-code">${escapeHTML(d.lotCode || '—')}</strong></td>
            <td><strong>${escapeHTML(d.srcType || 'Vầu/nứa')}</strong>${spec.altSrcField ? `<div class="x2-row-note">Nguồn: ${escapeHTML(d.srcRoute || spec.srcName)}</div>` : ''}</td>
            <td>${escapeHTML(d.srcSupplier || '—')}</td>
            <td>${d.srcDate ? formatDateDDMMYY(d.srcDate) : '—'}</td>
            <td class="text-right"><strong style="color:var(--primary);">${fmtKg(d.qtyIn)}</strong></td>
            <td class="text-right"><strong style="color:#16a34a;">${d.matrixUnit === 'count' ? d.qtyOk : fmtKg(d.qtyOk)}</strong></td>
            <td class="text-right" style="color:#dc2626;">${d.matrixUnit === 'count' ? d.qtyLoai : fmtKg(d.qtyLoai)}</td>
            <td class="text-right">${d.ratio == null ? '—' : fmtRatio(d.ratio) + '%'}</td>
            <td>${d.note ? `<div class="x2-row-note">${escapeHTML(d.note)}</div>` : '<span style="color:var(--text-muted);">—</span>'}</td>
            <td class="text-right">
              <button class="btn btn-icon btn-outline" title="Sửa" data-x1-edit="${escapeHTML(r.id)}" data-x1-card="${escapeHTML(spec.cardId)}" data-perm="x1"><i data-lucide="pencil"></i></button>
              <button class="btn btn-icon btn-danger" title="Xóa" data-x1-delete="${escapeHTML(r.id)}" data-x1-card="${escapeHTML(spec.cardId)}" data-perm="x1"><i data-lucide="trash-2"></i></button>
            </td>
          </tr>`
    });
  }
  // ─── (X1-CHAIN) HẾT ───

  // ─── CHÍP TRÊN THẺ LAUNCHER (đếm nhanh) ──────────────────────

export {
  x1LtBatchDate,
  x1LtBatchLotAllocations,
  x1LtBatchPlanOf,
  x1LtBatchRenderPreview,
  openX1LtBatchPanel,
  applyX1LtBatchText,
  handleX1LtImportFile,
  downloadX1LtTemplate,
  openX1LtPaperForm,
  x1TraceLotCodeOf,
  x1LocThanhLotNominalInputOf,
  x1BoSaySinhInputOf,
  x1LocThanhLotDoneOf,
  x1LocThanhMarkLotDone,
  x1LocThanhLotCumulativeFinishedOf,
  x1LocThanhSelectedMixedSummaryOf,
  x1LocThanhLotProgressOf,
  x1LocThanhClosedNoRatioLabelOf,
  x1LocThanhSourceSummaryOf,
  x1ChainDisplay,
  x1LocThanhOutputQtyOf,
  fillX1ChainOptions,
  x1ChainSyncLinked,
  x1ChainCalc,
  handleX1ChainSubmit,
  deleteX1Chain,
  renderX1ChainCard,
};