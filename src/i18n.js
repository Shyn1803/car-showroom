const T = {
  fan: { vi: 'Dự án của người hâm mộ, không liên kết với các hãng xe.', en: 'Fan project, not linked to the brands.' },
  sound: { vi: 'Âm thanh', en: 'Sound' }, other: { vi: 'EN', en: 'VI' }, otherLabel: { vi: 'Switch to English', en: 'Chuyển sang tiếng Việt' },
  scroll: { vi: 'Cuộn để xem gần hơn', en: 'Scroll for a closer look' },
  power: { vi: 'Công suất', en: 'Power' }, sprint: { vi: '0-100 km/h', en: '0-100 km/h' }, vmax: { vi: 'Tốc độ tối đa', en: 'Top speed' }, torque: { vi: 'Mô-men xoắn', en: 'Torque' }, hp: { vi: 'mã lực', en: 'hp' },
  year: { vi: 'Năm', en: 'Year' }, km: { vi: 'Số km', en: 'Mileage' }, engine: { vi: 'Động cơ', en: 'Engine' }, gearbox: { vi: 'Hộp số', en: 'Gearbox' }, colour: { vi: 'Màu', en: 'Colour' },
  pick: { vi: 'Chọn một chiếc.', en: 'Pick a car.' }, pickBody: { vi: 'Di chuột hoặc kéo để nhìn quanh. Bấm vào xe để xem gần.', en: 'Move the cursor or drag to look around. Click a car to see it up close.' },
  pickTouch: { vi: 'Kéo ngang để nhìn quanh. Chạm vào xe để xem gần.', en: 'Drag sideways to look around. Tap a car to see it up close.' },
  back: { vi: 'Về showroom', en: 'Back to showroom' }, example: { vi: 'Giá, năm và số km chỉ là ví dụ.', en: 'Price, year and mileage are examples.' },
  credits: { vi: 'Nguồn mô hình 3D', en: '3D model credits' }, again: { vi: 'Lái lại từ đầu', en: 'Drive it again' }, rev: { vi: 'Nẹt pô', en: 'Rev it' },
  prev: { vi: 'Xe trước', en: 'Previous car' }, next: { vi: 'Xe sau', en: 'Next car' }, gear: { vi: 'Số', en: 'Gear' }, close: { vi: 'Đóng', en: 'Close' }, gauge: { vi: 'Đồng hồ tốc độ: bấm để tới đoạn đó', en: 'Speedometer: click to jump' },
  nogl: { vi: 'Trình duyệt này không hỗ trợ WebGL 2 nên không dựng được cảnh 3D. Hãy thử Chrome, Edge, Firefox hoặc Safari bản mới, và bật tăng tốc phần cứng.', en: 'This browser has no WebGL 2, so the 3D scene cannot run. Try a recent Chrome, Edge, Firefox or Safari with hardware acceleration on.' },
};
let lang = 'vi';
try { lang = localStorage.getItem('dinh-lang') === 'en' ? 'en' : 'vi'; } catch { /* storage can be blocked */ }
export const getLang = () => lang;
export const setLang = (l) => { lang = l; document.documentElement.lang = l; try { localStorage.setItem('dinh-lang', l); } catch { /* same */ } };
export const t = (k) => T[k][lang];
export const pick = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o[lang] : o);
const loc = () => (lang === 'vi' ? 'de-DE' : 'en-US');
export const num = (v) => v.toLocaleString(loc());
export const eur = (v) => (lang === 'vi' ? `${num(v)} €` : `€${num(v)}`);
