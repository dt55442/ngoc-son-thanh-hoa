# HR overtime rest-day effective minutes

- **Mô tả lỗi:** Test gọi `hr.overtimePlannedText(restOtLegacy)` nhưng hàm trong ES module không được export.
- **Vị trí:** `js/hr.js` export block; test `tests/hr-overtime.test.mjs`.
- **Nguyên nhân:** Thêm hàm hiệu lực nhưng quên export hàm nhãn giờ tăng ca đã tồn tại để test và app có thể truy cập trực tiếp.
- **Cách sửa:** Export `overtimePlannedText` cùng `overtimeEffectivePlannedMin` trong export block của `js/hr.js`.
- **Retrospective:** Khi thêm engine/export mới, kiểm tra hàm public được test trực tiếp và export đồng bộ; rerun focused test.
