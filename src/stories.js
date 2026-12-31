// What each car says about itself on the way down the road. Same ten stops for everyone, so the camera and the scroll track are shared.
// Figures come from the manufacturers' launch material. Price, mileage, power, sprint and torque are filled in from data.js.
import { CARS } from './data.js';

// [enter, leave] on the scroll progress
const AT = [[0.074, 0.142], [0.158, 0.225], [0.24, 0.298], [0.315, 0.368], [0.385, 0.44], [0.468, 0.525], [0.545, 0.6], [0.617, 0.678], [0.705, 0.765], [0.9, 0.942]];
const tyres = (f, r) => [{ v: { vi: f, en: f }, l: { vi: 'trước', en: 'front' } }, { v: { vi: r, en: r }, l: { vi: 'sau', en: 'rear' } }];
const ch = (vi, en, viBody, enBody, stats) => ({ title: { vi, en }, body: { vi: viBody, en: enBody }, stats });
const fact = (vi, en, viLabel, enLabel) => ({ v: { vi, en }, l: { vi: viLabel, en: enLabel } });

const STORIES = {
  'audi-r8': {
    fact: fact('200 kg', '200 kg', 'khung nhôm và carbon', 'aluminium and carbon frame'),
    parts: [
      ch(['Xe đua,', 'có biển số.'], ['A race car', 'with plates.'], 'Khoảng một nửa linh kiện của nó dùng chung với bản đua R8 LMS GT3.', 'About half of its parts are shared with the R8 LMS GT3 race car.'),
      ch(['Khe hẹp,', 'ký ức dài.'], ['Thin slots,', 'long memory.'], 'Dãy khe dẹt phía trên lưới tản nhiệt gợi lại chiếc Audi Sport quattro. Phần còn lại là để hút gió.', 'The flat slots above the grille recall the Audi Sport quattro. The rest is there to breathe.'),
      ch(['Nhìn xa', 'hơn bạn.'], ['It sees further', 'than you do.'], 'Đèn trước LED, có thể chọn thêm đèn laser của Audi.', 'LED headlights, with Audi laser light as an option.'),
      ch(['Ngắn mũi.', 'Dài hơi.'], ['Short nose.', 'Deep lungs.'], 'Động cơ đặt giữa nên cabin dồn về trước, còn trọng lượng nằm gọn giữa hai trục. Cả xe nặng 1.595 kg.', 'The engine sits in the middle, so the cabin moves forward and the weight stays between the axles. It weighs 1,595 kg.'),
      ch(['Phanh gốm,', 'mâm phay.'], ['Ceramic discs,', 'milled rims.'], 'Bản mạnh nhất đi kèm đĩa phanh gốm carbon. Mâm phay 20 inch là tùy chọn.', 'The strongest version comes with carbon-ceramic discs. The milled 20-inch rims are an option.'),
      ch(['Mười xi-lanh.', 'Không tăng áp.'], ['Ten cylinders.', 'No turbo.'], 'Khối V10 5,2 lít nằm ngay sau lưng ghế và tự hít thở.', 'The 5.2-litre V10 sits right behind the seats and breathes on its own.'),
      ch(['Cánh gió đứng yên. Bạn thì không.'], ['The wing stays put. You will not.'], 'Cánh cố định, không mô-tơ, không nút bấm. Nó luôn ở đúng chỗ.', 'It is fixed: no motor, no button. It is always where it should be.'),
      ch(['Hai ống bầu dục,', 'một giọng.'], ['Two ovals,', 'one voice.'], 'V10 hát ở đây, không có tăng áp nào làm nhỏ tiếng nó. Đạp ga thử đi.', 'The V10 sings out here, with no turbo to muffle it. Press the throttle.'),
    ],
    road: { vi: 'Bốn bánh cùng kéo, tối đa 331 km/h. Cửa hầm ở ngay phía trước.', en: 'All four wheels pull, up to 331 km/h. The exit is just ahead.' },
  },
  'bmw-m4': {
    fact: fact('7.200', '7,200', 'vòng/phút tối đa', 'rpm redline'),
    parts: [
      ch(['Sáu xi-lanh,', 'một hàng thẳng.'], ['Six cylinders,', 'one straight line.'], 'Công thức cũ của M: máy đặt trước, hai cửa, và đủ ghế để rủ thêm bạn.', 'The old M recipe: engine up front, two doors, and seats for your friends.'),
      ch(['Ai cũng nhìn', 'cái mũi trước.'], ['Everyone looks', 'at the nose first.'], 'Lưới tản nhiệt không viền, cao và sâu. Nó to như vậy vì động cơ cần nhiều gió.', 'The grille has no frame. It is tall and deep because the engine needs the air.'),
      ch(['Chữ U', 'bằng ánh sáng.'], ['A letter U', 'made of light.'], 'Đèn LED toàn phần, dải sáng ban ngày uốn thành hình chữ U. Đèn laser là tùy chọn.', 'Full LED headlights, with daytime strips bent into a U. Laser light is an option.'),
      ch(['Mui carbon,', 'trọng tâm thấp.'], ['Carbon roof,', 'lower centre.'], 'Mui làm bằng nhựa gia cường sợi carbon, bớt nặng ở đúng chỗ cao nhất của xe.', 'The roof is carbon-fibre reinforced plastic. It saves weight at the highest point of the car.'),
      ch(['Trước 19,', 'sau 20.'], ['19 in front,', '20 behind.'], 'Mâm rèn hai cỡ. Bánh sau to hơn vì nó phải đẩy cả 650 Nm xuống đường.', 'Forged rims in two sizes. The rears are bigger because they put all 650 Nm down.', tyres('275/35 ZR19', '285/30 ZR20')),
      ch(['Ba lít.', 'Hai tăng áp.'], ['Three litres.', 'Two turbos.'], 'Nắp máy có hai rãnh sâu. Bên dưới là nắp quy-lát với phần lõi in 3D.', 'Two deep channels run down the bonnet. Under it, a cylinder head with a 3D-printed core.'),
      ch(['Vai rộng, đuôi gọn.'], ['Wide hips, short tail.'], 'Không có cánh gió lớn. Chỉ một gờ mảnh trên nắp cốp và bộ khuếch tán phía dưới.', 'No big wing. Just a thin lip on the boot and a diffuser below.'),
      ch(['Bốn ống,', 'mỗi ống 100 mm.'], ['Four pipes,', '100 mm each.'], 'Sáu xi-lanh thở ra ở đây. Đạp ga thử đi.', 'The straight six breathes out here. Press the throttle.'),
    ],
    road: { vi: '0 đến 200 km/h trong 12,5 giây. Cửa hầm ở ngay phía trước.', en: '0 to 200 km/h in 12.5 seconds. The exit is just ahead.' },
  },
  'amg-gt': {
    fact: fact('400+ kg', '400+ kg', 'lực ép ở 250 km/h', 'downforce at 250 km/h'),
    parts: [
      ch(['Nặng mùi', 'đường đua.'], ['It smells of', 'the race track.'], 'Chiếc AMG GT khắc nghiệt nhất: cánh gió hai tầng, lưỡi gió chỉnh tay, nắp máy carbon.', 'The harshest AMG GT: a two-storey wing, a splitter set by hand and a carbon bonnet.'),
      ch(['Lưới tản nhiệt', 'từ xe đua.'], ['A grille from', 'the race car.'], 'Các nan dọc lấy từ AMG GT3. Lưỡi gió bên dưới kéo ra bằng tay, nấc xa nhất chỉ dành cho đường đua.', 'The vertical bars come from the AMG GT3. The splitter below pulls out by hand, and its longest setting is for the track only.'),
      ch(['Ánh mắt', 'không đùa.'], ['Not a', 'friendly look.'], 'Đèn trước xếch lên theo vòm bánh. Ngay bên dưới là hốc gió lớn.', 'The headlights slant back along the wheel arches. Right below them sit large air intakes.'),
      ch(['Mũi dài,', 'người ngồi sau.'], ['Long nose,', 'driver at the back.'], 'Động cơ ở phía trước, hộp số ở trục sau. Ống carbon nối hai đầu chỉ nặng 13,9 kg.', 'The engine is up front, the gearbox at the rear axle. The carbon tube between them weighs only 13.9 kg.'),
      ch(['Gần như', 'lốp đua.'], ['Almost', 'a racing tyre.'], 'Michelin Pilot Sport Cup 2 R, có hai loại cao su để chọn.', 'Michelin Pilot Sport Cup 2 R, with two rubber compounds to choose from.', tyres('285/35 ZR19', '335/30 ZR20')),
      ch(['Tám xi-lanh.', 'Trục khuỷu phẳng.'], ['Eight cylinders.', 'A flat crank.'], 'Nắp máy carbon mở hai khe lớn để xả gió nóng. V8 tăng áp kép nằm ngay bên dưới.', 'The carbon bonnet has two large outlets for hot air. The twin-turbo V8 sits right below.'),
      ch(['Hai tầng cánh, một việc.'], ['Two storeys of wing, one job.'], 'Cánh lật ở tầng trên tự xoay 20 độ, lúc cần bám đường, lúc cần chạy nhanh.', 'The flap in the upper blade turns by 20 degrees, sometimes for grip, sometimes for speed.'),
      ch(['Ống xả', 'hai bên.'], ['Pipes', 'on both sides.'], 'V8 trục phẳng lên vòng nhanh và kêu gắt. Đạp ga thử đi.', 'The flat-plane V8 revs fast and sounds sharp. Press the throttle.'),
    ],
    road: { vi: 'Chưa tới 9 giây để đạt 200 km/h. Cửa hầm ở ngay phía trước.', en: 'Under nine seconds to 200 km/h. The exit is just ahead.' },
  },
  'porsche-gt3': {
    fact: fact('1.435 kg', '1,435 kg', 'bản số PDK', 'with PDK gearbox'),
    parts: [
      ch(['Chín nghìn', 'vòng mỗi phút.'], ['Nine thousand', 'revs.'], 'Không tăng áp, không hybrid. Chỉ có một cây kim rất bận.', 'No turbo, no hybrid. Just a very busy needle.'),
      ch(['Treo trước', 'từ xe đua.'], ['Front axle', 'from a race car.'], 'Tay đòn kép của 911 RSR, lần đầu có mặt trên một chiếc 911 chạy phố.', 'The double wishbones of the 911 RSR, on a road-going 911 for the first time.'),
      ch(['Tròn,', 'như mọi khi.'], ['Round,', 'as always.'], 'Đèn tròn đặt cao trên chắn bùn, đúng kiểu 911 từ đời đầu tiên.', 'Round lamps, high on the wings, just as on the very first 911.'),
      ch(['Một đường cong,', 'giữ mãi.'], ['One curve,', 'kept forever.'], 'Mái xe đổ một mạch xuống đuôi. Nắp trước làm bằng nhựa gia cường sợi carbon.', 'The roof falls to the tail in one line. The front lid is carbon-fibre reinforced plastic.'),
      ch(['Trước 20,', 'sau 21.'], ['20 in front,', '21 behind.'], 'Lốp Michelin Cup 2. Bánh sau rộng hơn hẳn, vì cả động cơ nằm ở phía đó.', 'Michelin Cup 2 tyres. The rears are much wider, because the whole engine lives at that end.', tyres('255/35 ZR20', '315/30 ZR21')),
      ch(['Sáu xi-lanh', 'nằm ngang.'], ['Six cylinders,', 'lying flat.'], 'Khối boxer 4,0 lít nằm sau cả trục sau. Mỗi xi-lanh có một bướm ga riêng.', 'The 4.0-litre boxer sits behind the rear axle. Every cylinder has its own throttle.'),
      ch(['Cánh gió cổ thiên nga.'], ['A swan-neck wing.'], 'Giá đỡ móc từ phía trên để mặt dưới của cánh sạch gió. Mặt dưới mới là chỗ tạo lực ép.', 'The mounts hook on from above and leave the underside clean. The underside is what makes the downforce.'),
      ch(['Nhẹ đi', '10 kg.'], ['10 kg', 'lighter.'], 'Ống xả thép không gỉ, hai họng ở giữa. Đạp ga thử đi.', 'A stainless steel exhaust, twin pipes in the middle. Press the throttle.'),
    ],
    road: { vi: '0 đến 200 km/h trong 10,8 giây. Cửa hầm ở ngay phía trước.', en: '0 to 200 km/h in 10.8 seconds. The exit is just ahead.' },
  },
  'ferrari-sf90': {
    fact: fact('390 kg', '390 kg', 'lực ép ở 250 km/h', 'downforce at 250 km/h'),
    parts: [
      ch(['Chín mươi năm', 'đường đua.'], ['Ninety years', 'of racing.'], 'Cái tên nhắc 90 năm đội Scuderia Ferrari. Đây cũng là chiếc Ferrari hybrid cắm sạc đầu tiên.', 'The name marks 90 years of Scuderia Ferrari. It is also the first plug-in hybrid Ferrari.'),
      ch(['Hai mô-tơ', 'ở đầu xe.'], ['Two motors', 'in the nose.'], 'Hai mô-tơ điện kéo trục trước. Hộp số không có số lùi, nên chính chúng lo việc lùi xe.', 'Two electric motors pull the front axle. The gearbox has no reverse, so they do the backing up.'),
      ch(['Chữ C', 'bằng ánh sáng.'], ['A letter C', 'made of light.'], 'Đèn LED ma trận, lần đầu xuất hiện trên một chiếc Ferrari.', 'Matrix LED headlights, a first for Ferrari.'),
      ch(['Cabin dồn', 'về phía trước.'], ['The cabin', 'moves forward.'], 'Phần sau nhường chỗ cho V8. Chỉ dùng điện, nó vẫn đi được 25 km và nhanh tới 135 km/h.', 'The rear is left to the V8. On electricity alone it still goes 25 km, at up to 135 km/h.'),
      ch(['Mâm biết', 'thổi gió.'], ['Rims that', 'move air.'], 'Mâm rèn, từng nan được tạo hình theo luồng khí.', 'Forged rims, with every spoke shaped by the airflow.', tyres('255/35 ZR20', '315/30 ZR20')),
      ch(['Xăng cộng điện,', 'một nghìn.'], ['Petrol plus volts:', 'one thousand.'], 'V8 lo 780 mã lực, ba mô-tơ điện góp thêm 220.', 'The V8 makes 780, three electric motors add 220.'),
      ch(['Cánh gió đang trốn.'], ['The wing is hiding.'], 'Khi cần bám đường, một phần đuôi xe hạ xuống để hứng gió. Lúc khác nó nằm phẳng.', 'When it needs grip, part of the tail drops to catch the air. The rest of the time it lies flat.'),
      ch(['Ống xả', 'đặt cao.'], ['Pipes,', 'set high.'], 'V8 gào ra ở nửa trên của đuôi xe. Đạp ga thử đi.', 'The V8 screams out through the upper half of the tail. Press the throttle.'),
    ],
    road: { vi: '0 đến 200 km/h trong 6,7 giây. Cửa hầm ở ngay phía trước.', en: '0 to 200 km/h in 6.7 seconds. The exit is just ahead.' },
  },
  'bugatti-chiron': {
    fact: fact('1 / 60', '1 of 60', 'trên thế giới', 'worldwide'),
    parts: [
      ch(['Sinh ra', 'cho khúc cua.'], ['Built for', 'corners.'], 'Pur Sport đổi tốc độ tối đa lấy độ bám. Nhẹ hơn 50 kg, và chỉ có sáu mươi chiếc.', 'The Pur Sport trades top speed for grip. It is 50 kg lighter, and only sixty exist.'),
      ch(['Số mười sáu,', 'không giấu ai.'], ['Sixteen,', 'for all to see.'], 'Con số trên lưới móng ngựa nói lên thứ nằm sau ghế. Lưới tản nhiệt to hơn để giữ nó mát.', 'The number on the horseshoe says what sits behind the seats. The grille grew to keep it cool.'),
      ch(['Bốn ô vuông', 'ánh sáng.'], ['Four squares', 'of light.'], 'Chúng sáng lần lượt, từ trong ra ngoài. Khe tối bên cạnh là hốc gió, không phải bóng đổ.', 'They light up one by one, from the inside out. The dark gap beside them is an air intake, not a shadow.'),
      ch(['Sắc đồng', 'biết phát sáng.'], ['Copper', 'that glows.'], 'Sơn ánh kim, lớp chồng lên lớp. Phần ba phía dưới để trần sợi carbon, nên xe trông như dính xuống đường.', 'Metallic paint, layer upon layer. The lower third stays in bare carbon, so the car looks glued to the road.'),
      ch(['Bớt 16 kg', 'ở bộ mâm.'], ['16 kg off', 'the wheels.'], 'Mâm magie. Mỗi ký không phải quay là một ký bớt phải dừng.', 'Magnesium rims. Every kilo that does not spin is one less to stop.', tyres('285/30 R20', '355/25 R21')),
      ch(['Tám lít.', 'Bốn tăng áp.'], ['Eight litres.', 'Four turbos.'], 'Khối W16 nằm lộ thiên sau lưng ghế, vì giấu nó đi thì phí.', 'The W16 sits in the open behind the seats. Hiding it would be a waste.'),
      ch(['Một đường, từ đầu đến cuối.'], ['One line, end to end.'], 'Phía trên là cánh gió cố định rộng 1,90 m. Bỏ cơ cấu nâng hạ giúp nhẹ đi 10 kg.', 'Above it, a fixed wing 1.90 m wide. Losing the mechanism saves 10 kg.'),
      ch(['Titan', 'in 3D.'], ['3D-printed', 'titanium.'], 'W16 thở ra ở đây. Đạp ga thử đi.', 'The W16 breathes out here. Press the throttle.'),
    ],
    road: { vi: '0 đến 200 km/h trong 5,5 giây. Cửa hầm ở ngay phía trước.', en: '0 to 200 km/h in 5.5 seconds. The exit is just ahead.' },
  },
};

const ROAD = { vi: ['Con đường', 'là của nó.'], en: ['It owns', 'the road.'] };
const HOME = ch(['Về nhà.'], ['Home.'], 'ĐỈNH có bảy chỗ đỗ trước cửa, một phòng trưng bày và một bãi đáp trực thăng trên nóc.', 'ĐỈNH has seven spaces at the door, a showroom inside and a helipad on the roof.');
const vi = (n) => n.toLocaleString('de-DE'), en = (n) => n.toLocaleString('en-US');

// The ten chapters of car i. Rarity or a defining figure first, price last.
export function chapters(i) {
  const c = CARS[i], s = STORIES[c.id];
  const list = [...s.parts, { title: ROAD, body: s.road }, HOME].map((x, k) => ({ ...x, at: AT[k], wide: k === 6, rev: k === 7 }));
  list[0].stats = [{ ...s.fact, at: 0.082 }, { ...fact(`${vi(c.km)} km`, `${en(c.km)} km`, 'đã lăn bánh', 'on the clock'), at: 0.095 }, { ...fact(`${vi(c.price)} €`, `€${en(c.price)}`, 'chưa gồm thuế', 'before tax'), at: 0.108 }];
  list[5].stats = [fact(`${vi(c.hp)} mã lực`, `${en(c.hp)} hp`, 'công suất', 'power'), fact(`${c.sprint.toFixed(1).replace('.', ',')} s`, `${c.sprint.toFixed(1)} s`, '0-100 km/h', '0-100 km/h'), fact(`${vi(c.nm)} Nm`, `${en(c.nm)} Nm`, 'mô-men xoắn', 'torque')];
  return list;
}
