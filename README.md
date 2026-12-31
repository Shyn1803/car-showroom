# ĐỈNH, showroom siêu xe 3D

Trang web dựng 3D thời gian thực: sang số để đổi xe, cuộn để chính chiếc xe đang xem lăn bánh ra khỏi phòng, chạy qua hầm và đường biển, rồi chọn một chiếc trong phòng trưng bày.

## Chạy

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # ra thư mục dist/, tải lên host tĩnh nào cũng được
npm run preview   # xem bản đã build
```

Cần trình duyệt có WebGL 2 (Chrome, Edge, Firefox, Safari bản mới) và bật tăng tốc phần cứng.

## Điều khiển

| Ở đâu | Làm gì |
| --- | --- |
| Slider | bấm cần số, phím `1` đến `6`, `←` `→`, vuốt ngang |
| Hành trình | cuộn; bấm vào đồng hồ tốc độ để nhảy tới đoạn đó |
| Showroom | di chuột hoặc kéo để nhìn quanh, bấm vào xe hoặc nhãn |
| Xem xe | kéo để xoay, `←` `→` đổi xe, `Esc` để về |

Đường dẫn thẳng tới một xe: `#xe/ferrari-sf90` (thay bằng id khác trong `src/data.js`).

## Sửa nội dung

- `src/data.js`: xe, thông số, màu sơn, và điểm máy quay dừng trên từng xe (`rig`: bánh trước, nắp máy, ống xả, chỗ phụt lửa). `node pipeline/measure.mjs public/models` in ra toạ độ bánh xe và kích thước từng mô hình.
- `src/stories.js`: lời giới thiệu riêng của từng xe trên đường và vị trí xuất hiện trên thanh cuộn (`AT`).
- `src/i18n.js`: chữ giao diện tiếng Việt và tiếng Anh.
- `src/audio.js`: tiếng động cơ. Mỗi xe có một file `public/snd/<id>.mp3` gồm một lần nẹt pô nguyên bản và các vòng lặp ở nhiều mức vòng tua, trang trộn chúng theo tốc độ cuộn. Chỉ tải khi người xem bật âm thanh.
- `src/gl/stage.js`: vị trí phòng, cửa hầm và đường xe đánh lái ra.
- `src/gl/drive.js`: đường đi của camera và của xe (bảng `rows` đầu file).
- `src/gl/showroom.js`: vị trí xe trong phòng (`SPOTS`).

## Cách trang giữ được độ mượt

- Mỗi xe gộp còn 22 đến 26 lệnh vẽ (bản gốc có xe hơn 3.000). Bóng phản chiếu và xe ở xa dùng bản nhẹ, một lệnh vẽ.
- Vạch đường, ánh sáng, bóng đổ và phản chiếu của sàn nằm trong một shader; nhiễu dựng sẵn thành ảnh thay vì tính từng điểm ảnh.
- Khi nhìn từ trên cao thì bỏ lượt vẽ gương vì không ai thấy.
- Trong lúc tải, trang đo tốc độ GPU thật rồi chọn độ phân giải, nên không phải đổi giữa lúc cuộn.
- Đứng yên thì không vẽ lại.

Tham số thử nghiệm: `?p=0.5` mở thẳng một vị trí cuộn, `?dpr=1` khoá độ phân giải, `__app.stats()` và `__app.bench()` trong console.

## Mô hình 3D và giấy phép

Các mô hình xe của **Ddiaz Design** trên Sketchfab, đăng theo **CC BY-NC-SA 4.0**: phải ghi nguồn, **không dùng cho mục đích thương mại**, bản chỉnh sửa phải giữ cùng giấy phép.
Trực thăng của **antonmoek**, CC BY 4.0. Danh sách đầy đủ kèm đường dẫn: `assets-src/sources.json` và mục "Nguồn mô hình 3D và âm thanh" trên trang.
Muốn dùng thương mại thì phải thay toàn bộ mô hình xe bằng bản có giấy phép phù hợp, và xin phép dùng tên, logo của hãng.

Các mô hình đã được chỉnh: gộp vật liệu, giảm lưới, nén, tách bánh xe. Script nằm trong `pipeline/`.
### Âm thanh

Tiếng động cơ cắt từ bản thu xe thật trên Wikimedia Commons, **CC BY 3.0** (phải ghi tên người đăng; đã liệt kê trong `CREDITS` ở `src/data.js`).

| Xe | Nẹt pô | Vòng lặp khi chạy |
| --- | --- | --- |
| Audi R8 V10 | R8 V10, pô Ragazzon | Huracán Performante (cùng máy V10 5.2) |
| BMW M4 Competition | M3 Competition, pô Fi Exhaust | M4 Competition, thu trong xe |
| AMG GT Black Series | AMG GT, pô Fi Exhaust | AMG GT; tua cao lấy từ E 63 AMG (cùng dòng V8 4.0 tăng áp kép) |
| Porsche 911 GT3 | 911 GT3 (992), pô Fi Exhaust | 911 GT3 (992) và GT3 RS (991) |
| Ferrari SF90 | SF90 Spider, pô Novitec | như bên trái |
| Bugatti Chiron | Chiron | như bên trái |

Dựng lại: đặt các bản thu vào `assets-src/raw/snd/` theo tên trong `SOURCES`, rồi chạy `python -X utf8 pipeline/sounds.py`.

Phông chữ: Archivo và Be Vietnam Pro (SIL Open Font License).

## Kiểm tra

```bash
cd pipeline && npm install
node e2e.mjs ../dist                  # hành vi: cần số, cuộn, showroom, bàn phím, điện thoại, giảm chuyển động
node regress.mjs ../dist              # các lỗi đã sửa sau khi rà soát mã
node overlap.mjs ../dist - 390x664+81 360x660+56/en 844x390   # chữ đè nhau, đè lên xe, tràn màn hình trên điện thoại (+81: thanh địa chỉ)
node hear.mjs ../dist hear.wav 0       # thu lại đúng âm thanh trang phát ra, theo từng xe (0-5)
node perf.mjs ../dist 1920x1080 12    # nhịp khung hình khi cuộn hết trang
node bench.mjs ../dist 1920x1080      # thời gian GPU từng cảnh
node cars.mjs ../dist 1920x1080       # thời gian GPU của từng xe trên đường
```
