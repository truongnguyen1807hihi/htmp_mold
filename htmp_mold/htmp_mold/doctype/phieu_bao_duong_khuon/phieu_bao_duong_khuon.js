frappe.ui.form.on("Phieu Bao Duong Khuon", {
  async onload(frm) {
    if (
      frm.is_new() &&
      frm.doc.ma_khuon &&
      !(frm.doc.chi_tiet_bao_duong || []).length
    ) {
      await khoi_tao_phieu_bao_duong(frm);
    }
  },

  async refresh(frm) {
    tinh_ket_qua_tong(frm);
    await hien_thi_huong_dan_bao_duong(frm);
  },

  async ma_khuon(frm) {
    if (!frm.doc.ma_khuon) {
      await frm.set_value("so_shot_thuc_hien", 0);
      return;
    }

    await khoi_tao_phieu_bao_duong(frm);
  },

  async trang_thai(frm) {
    if (frm.doc.trang_thai === "Đang thực hiện") {
      if (!frm.doc.nguoi_thuc_hien) {
        await frm.set_value(
          "nguoi_thuc_hien",
          frappe.session.user
        );
      }

      if (!frm.doc.ngay_bat_dau) {
        await frm.set_value(
          "ngay_bat_dau",
          frappe.datetime.get_today()
        );
      }
    }

    if (
      frm.doc.trang_thai === "Hoàn thành" &&
      !frm.doc.ngay_hoan_thanh
    ) {
      await frm.set_value(
        "ngay_hoan_thanh",
        frappe.datetime.get_today()
      );
    }
  },

  validate(frm) {
    tinh_ket_qua_tong(frm);
  },
});


frappe.ui.form.on("Chi Tiet Bao Duong", {
  ket_qua(frm) {
    tinh_ket_qua_tong(frm);
  },

  chi_tiet_bao_duong_add(frm) {
    tinh_ket_qua_tong(frm);
  },

  chi_tiet_bao_duong_remove(frm) {
    tinh_ket_qua_tong(frm);
  },
});


/**
 * Khởi tạo thông tin phiếu sau khi chọn khuôn.
 */
async function khoi_tao_phieu_bao_duong(frm) {
  await lay_so_shot_tu_ho_so_khuon(frm);
  await tu_dong_nap_checklist(frm);
  await hien_thi_huong_dan_bao_duong(frm);
}


/**
 * Chụp lại số shot hiện tại của Hồ Sơ Khuôn.
 */
async function lay_so_shot_tu_ho_so_khuon(frm) {
  if (!frm.doc.ma_khuon) {
    await frm.set_value("so_shot_thuc_hien", 0);
    return;
  }

  try {
    const result = await frappe.db.get_value(
      "Ho So Khuon",
      frm.doc.ma_khuon,
      "so_shot_hien_tai"
    );

    const soShot = Number(
      result?.message?.so_shot_hien_tai || 0
    );

    await frm.set_value(
      "so_shot_thuc_hien",
      soShot
    );
  } catch (error) {
    console.error(
      "Lỗi lấy số shot:",
      error
    );

    frappe.msgprint({
      title: __("Không thể lấy số shot"),
      message: __(
        "Không thể đọc số shot hiện tại từ Hồ Sơ Khuôn."
      ),
      indicator: "red",
    });
  }
}


/**
 * Lấy CHECK_ITEM từ Tham Chieu Bao Duong
 * và tạo các dòng Chi Tiet Bao Duong.
 */
async function tu_dong_nap_checklist(frm) {
  if (!frm.doc.ma_khuon) {
    return;
  }

  // Không ghi đè checklist đã có.
  if (
    (frm.doc.chi_tiet_bao_duong || []).length > 0
  ) {
    return;
  }

  frappe.dom.freeze(
    __("Đang tải checklist bảo dưỡng...")
  );

  try {
    const danhSach = await frappe.db.get_list(
      "Tham Chieu Bao Duong",
      {
        filters: {
          loai_tham_chieu: "CHECK_ITEM",
        },

        fields: [
          "tieu_de",
          "noi_dung",
          "thu_tu",
        ],

        order_by: "thu_tu asc",
        limit_page_length: 500,
      }
    );

    if (!danhSach.length) {
      frappe.msgprint({
        title: __("Chưa có checklist"),
        message: __(
          "Chưa khai báo CHECK_ITEM trong Tham Chieu Bao Duong."
        ),
        indicator: "orange",
      });

      return;
    }

    danhSach.forEach((item) => {
      const row = frm.add_child(
        "chi_tiet_bao_duong"
      );

      row.hang_muc = item.tieu_de || "";
      row.noi_dung = item.noi_dung || "";
      row.ket_qua = "";
    });

    frm.refresh_field(
      "chi_tiet_bao_duong"
    );

    frm.dirty();

    frappe.show_alert(
      {
        message: __(
          "Đã tải {0} hạng mục bảo dưỡng.",
          [danhSach.length]
        ),
        indicator: "green",
      },
      5
    );
  } catch (error) {
    console.error(
      "Lỗi tải checklist bảo dưỡng:",
      error
    );

    frappe.msgprint({
      title: __("Không thể tải checklist"),
      message: __(
        "Có lỗi khi đọc dữ liệu Tham Chieu Bao Duong."
      ),
      indicator: "red",
    });
  } finally {
    frappe.dom.unfreeze();
  }
}


/**
 * Hiển thị GUIDE và NOTE trong field HTML.
 */
async function hien_thi_huong_dan_bao_duong(frm) {
  const field =
    frm.fields_dict.huong_dan_bao_duong_html;

  if (!field) {
    return;
  }

  const $wrapper =
    field.$wrapper || $(field.wrapper);

  $wrapper.html(`
    <div class="maintenance-reference-loading">
      ${__("Đang tải hướng dẫn bảo dưỡng...")}
    </div>
  `);

  try {
    const danhSach = await frappe.db.get_list(
      "Tham Chieu Bao Duong",
      {
        filters: {
          loai_tham_chieu: [
            "in",
            ["GUIDE", "NOTE"],
          ],
        },

        fields: [
          "loai_tham_chieu",
          "tieu_de",
          "noi_dung",
          "thu_tu",
        ],

        order_by: "thu_tu asc",
        limit_page_length: 500,
      }
    );

    const guides = danhSach.filter(
      (item) =>
        item.loai_tham_chieu === "GUIDE"
    );

    const notes = danhSach.filter(
      (item) =>
        item.loai_tham_chieu === "NOTE"
    );

    $wrapper.html(
      tao_html_huong_dan(
        guides,
        notes
      )
    );
  } catch (error) {
    console.error(
      "Lỗi tải hướng dẫn bảo dưỡng:",
      error
    );

    $wrapper.html(`
      <div class="maintenance-reference-error">
        ${__(
          "Không thể tải hướng dẫn bảo dưỡng."
        )}
      </div>
    `);
  }
}


/**
 * Tạo giao diện GUIDE và NOTE.
 */
function tao_html_huong_dan(
  guides,
  notes
) {
  const guideHtml = guides.length
    ? guides
        .map(
          (item, index) => `
            <div class="maintenance-guide-item">
              <div class="maintenance-guide-number">
                ${index + 1}
              </div>

              <div class="maintenance-guide-content">
                <div class="maintenance-guide-title">
                  ${escape_html(
                    item.tieu_de ||
                      `Hướng dẫn ${index + 1}`
                  )}
                </div>

                <div class="maintenance-guide-description">
                  ${format_multiline_text(
                    item.noi_dung
                  )}
                </div>
              </div>
            </div>
          `
        )
        .join("")
    : `
        <div class="maintenance-empty">
          ${__(
            "Chưa khai báo hướng dẫn bảo dưỡng."
          )}
        </div>
      `;

  const noteHtml = notes.length
    ? `
        <div class="maintenance-note-box">
          <div class="maintenance-note-header">
            ⚠ ${__("Lưu ý đặc biệt")}
          </div>

          ${notes
            .map(
              (item) => `
                <div class="maintenance-note-item">
                  <strong>
                    ${escape_html(
                      item.tieu_de || "Lưu ý"
                    )}
                  </strong>

                  <div>
                    ${format_multiline_text(
                      item.noi_dung
                    )}
                  </div>
                </div>
              `
            )
            .join("")}
        </div>
      `
    : "";

  return `
    <style>
      .maintenance-reference-wrapper {
        display: grid;
        gap: 12px;

        margin-bottom: 15px;
      }

      .maintenance-reference-title {
        color: var(--heading-color, #111827);

        font-size: 14px;
        font-weight: 800;
      }

      .maintenance-guide-list {
        display: grid;
        gap: 8px;
      }

      .maintenance-guide-item {
        display: grid;
        grid-template-columns:
          32px minmax(0, 1fr);
        gap: 10px;

        padding: 10px 12px;

        background:
          var(--subtle-fg, #f8fafc);

        border:
          1px solid
          var(--border-color, #e5e7eb);

        border-radius: 9px;
      }

      .maintenance-guide-number {
        display: flex;
        align-items: center;
        justify-content: center;

        width: 30px;
        height: 30px;

        background: #dbeafe;
        color: #1d4ed8;

        border-radius: 50%;

        font-size: 12px;
        font-weight: 800;
      }

      .maintenance-guide-content {
        min-width: 0;
      }

      .maintenance-guide-title {
        color:
          var(--heading-color, #111827);

        font-size: 12px;
        font-weight: 800;
      }

      .maintenance-guide-description {
        margin-top: 3px;

        color:
          var(--text-muted, #64748b);

        font-size: 11px;
        line-height: 1.5;
      }

      .maintenance-note-box {
        padding: 11px 13px;

        background: #fff7ed;
        color: #9a3412;

        border: 1px solid #fdba74;
        border-radius: 9px;
      }

      .maintenance-note-header {
        margin-bottom: 8px;

        font-size: 12px;
        font-weight: 800;
      }

      .maintenance-note-item {
        padding: 7px 0;

        border-bottom:
          1px dashed #fdba74;

        font-size: 11px;
        line-height: 1.5;
      }

      .maintenance-note-item:last-child {
        border-bottom: none;
      }

      .maintenance-empty,
      .maintenance-reference-loading,
      .maintenance-reference-error {
        padding: 12px;

        color:
          var(--text-muted, #64748b);

        background:
          var(--subtle-fg, #f8fafc);

        border:
          1px dashed
          var(--border-color, #d1d5db);

        border-radius: 8px;

        font-size: 11px;
        text-align: center;
      }

      .maintenance-reference-error {
        color: #b91c1c;
        background: #fef2f2;
        border-color: #fecaca;
      }
    </style>

    <div class="maintenance-reference-wrapper">
      <div class="maintenance-reference-title">
        ${__("Hướng dẫn thực hiện")}
      </div>

      <div class="maintenance-guide-list">
        ${guideHtml}
      </div>

      ${noteHtml}
    </div>
  `;
}


/**
 * Có Theo dõi → Theo dõi.
 * Tất cả Đạt → Đạt.
 * Còn dòng trống → để trống.
 */
async function tinh_ket_qua_tong(frm) {
  const danhSach =
    frm.doc.chi_tiet_bao_duong || [];

  const cacKetQua = danhSach.map(
    (row) =>
      String(row.ket_qua || "").trim()
  );

  let ketQuaTong = "";

  if (
    danhSach.length > 0 &&
    cacKetQua.every(Boolean)
  ) {
    ketQuaTong = cacKetQua.includes(
      "Theo dõi"
    )
      ? "Theo dõi"
      : "Đạt";
  }

  // Phiếu đã Submit chỉ hiển thị dữ liệu,
  // không làm document bị dirty.
  if (frm.doc.docstatus !== 0) {
    frm.refresh_field("ket_qua_tong");
    return;
  }

  if (
    (frm.doc.ket_qua_tong || "") !==
    ketQuaTong
  ) {
    await frm.set_value(
      "ket_qua_tong",
      ketQuaTong
    );

    frm.refresh_field(
      "ket_qua_tong"
    );
  }
}


/**
 * Escape HTML để tránh nội dung tham chiếu
 * phá vỡ giao diện.
 */
function escape_html(value) {
  return $("<div>")
    .text(
      value === null ||
      value === undefined
        ? ""
        : String(value)
    )
    .html();
}


/**
 * Giữ xuống dòng trong nội dung hướng dẫn.
 */
function format_multiline_text(value) {
  return escape_html(value || "")
    .replace(/\n/g, "<br>");
}