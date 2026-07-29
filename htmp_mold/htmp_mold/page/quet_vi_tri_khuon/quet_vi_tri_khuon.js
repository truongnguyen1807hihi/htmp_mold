frappe.pages["quet-vi-tri-khuon"].on_page_load = function (wrapper) {
  new QuetViTriKhuonPage(wrapper);
};


class QuetViTriKhuonPage {
  constructor(wrapper) {
    this.wrapper = wrapper;

    this.state = {
      vi_tri_hien_tai: null,
      vi_tri_moi: null,
      processing: false,
    };

    this.page = frappe.ui.make_app_page({
      parent: wrapper,
      title: "Quét vị trí khuôn",
      single_column: true,
    });

    this.render();
    this.bind_events();
    this.reset();
  }

  render() {
    $(this.page.body).html(`
      <style>
        .mold-scan-page {
          max-width: 760px;
          margin: 20px auto;
          padding-bottom: 40px;
        }

        .mold-scan-header {
          background: #ffffff;
          border: 1px solid #dfe3e8;
          border-radius: 14px;
          padding: 18px 20px;
          margin-bottom: 16px;
        }

        .mold-scan-header h2 {
          margin: 0 0 6px;
          font-size: 23px;
          font-weight: 700;
        }

        .mold-scan-header p {
          margin: 0;
          color: #667085;
        }

        .scan-step {
          background: #ffffff;
          border: 2px solid #e4e7ec;
          border-radius: 14px;
          padding: 18px;
          margin-bottom: 14px;
          transition: 0.2s ease;
        }

        .scan-step.active {
          border-color: #2490ef;
          box-shadow: 0 0 0 3px rgba(36, 144, 239, 0.12);
        }

        .scan-step.done {
          border-color: #12b76a;
          background: #f6fef9;
        }

        .scan-step.disabled {
          opacity: 0.55;
        }

        .scan-step-title {
          display: flex;
          align-items: center;
          gap: 10px;
          margin-bottom: 12px;
          font-size: 17px;
          font-weight: 700;
        }

        .scan-step-number {
          width: 31px;
          height: 31px;
          display: inline-flex;
          justify-content: center;
          align-items: center;
          border-radius: 50%;
          background: #eef4ff;
          color: #175cd3;
          font-weight: 700;
        }

        .scan-input {
          width: 100%;
          height: 58px;
          border: 2px solid #d0d5dd;
          border-radius: 10px;
          padding: 0 16px;
          font-size: 20px;
          font-weight: 600;
          text-transform: uppercase;
          outline: none;
          background: #ffffff;
        }

        .scan-input:focus {
          border-color: #2490ef;
          box-shadow: 0 0 0 3px rgba(36, 144, 239, 0.12);
        }

        .scan-input:disabled {
          background: #f2f4f7;
          color: #667085;
        }

        .scan-info {
          margin-top: 12px;
          padding: 12px 14px;
          border-radius: 9px;
          background: #f2f4f7;
          font-size: 15px;
          line-height: 1.6;
          display: none;
        }

        .scan-result {
          margin-top: 18px;
        }

        .scan-message {
          border-radius: 12px;
          padding: 18px;
          font-size: 17px;
          line-height: 1.6;
        }

        .scan-message.success {
          background: #ecfdf3;
          border: 2px solid #12b76a;
          color: #027a48;
        }

        .scan-message.error {
          background: #fef3f2;
          border: 2px solid #f04438;
          color: #b42318;
        }

        .scan-message.processing {
          background: #eff8ff;
          border: 2px solid #2e90fa;
          color: #175cd3;
        }

        .scan-actions {
          display: flex;
          justify-content: flex-end;
          margin-top: 15px;
        }

        .scan-reset-button {
          min-height: 44px;
          padding: 8px 18px;
          border: 1px solid #d0d5dd;
          border-radius: 9px;
          background: #ffffff;
          font-weight: 600;
        }

        @media (max-width: 767px) {
          .mold-scan-page {
            margin: 8px auto;
          }

          .mold-scan-header,
          .scan-step {
            border-radius: 10px;
          }

          .scan-input {
            height: 64px;
            font-size: 22px;
          }
        }
      </style>

      <div class="mold-scan-page">
        <div class="mold-scan-header">
          <h2>Di chuyển vị trí khuôn</h2>
          <p>
            Quét lần lượt vị trí hiện tại, vị trí chuyển đến
            và mã QR trên khuôn.
          </p>
        </div>

        <div class="scan-step" data-step="1">
          <div class="scan-step-title">
            <span class="scan-step-number">1</span>
            Quét vị trí hiện tại
          </div>

          <input
            id="scan-current-location"
            class="scan-input"
            type="text"
            inputmode="none"
            autocomplete="off"
            autocorrect="off"
            spellcheck="false"
            placeholder="Bắn mã vị trí hiện tại"
          >

          <div
            id="current-location-info"
            class="scan-info"
          ></div>
        </div>

        <div class="scan-step disabled" data-step="2">
          <div class="scan-step-title">
            <span class="scan-step-number">2</span>
            Quét vị trí chuyển đến
          </div>

          <input
            id="scan-new-location"
            class="scan-input"
            type="text"
            inputmode="none"
            autocomplete="off"
            autocorrect="off"
            spellcheck="false"
            placeholder="Bắn mã vị trí cần chuyển đến"
            disabled
          >

          <div
            id="new-location-info"
            class="scan-info"
          ></div>
        </div>

        <div class="scan-step disabled" data-step="3">
          <div class="scan-step-title">
            <span class="scan-step-number">3</span>
            Quét mã khuôn
          </div>

          <input
            id="scan-mold-code"
            class="scan-input"
            type="text"
            inputmode="none"
            autocomplete="off"
            autocorrect="off"
            spellcheck="false"
            placeholder="Bắn mã QR trên khuôn"
            disabled
          >
        </div>

        <div id="scan-result" class="scan-result"></div>

        <div class="scan-actions">
          <button
            id="scan-reset-button"
            class="scan-reset-button"
            type="button"
          >
            Làm lại
          </button>
        </div>
      </div>
    `);

    this.$body = $(this.page.body);

    this.$current = this.$body.find(
      "#scan-current-location"
    );

    this.$new = this.$body.find(
      "#scan-new-location"
    );

    this.$mold = this.$body.find(
      "#scan-mold-code"
    );

    this.$current_info = this.$body.find(
      "#current-location-info"
    );

    this.$new_info = this.$body.find(
      "#new-location-info"
    );

    this.$result = this.$body.find(
      "#scan-result"
    );
  }

  bind_events() {
    this.bind_scan_input(
      this.$current,
      () => this.handle_current_location()
    );

    this.bind_scan_input(
      this.$new,
      () => this.handle_new_location()
    );

    this.bind_scan_input(
      this.$mold,
      () => this.handle_mold_scan()
    );

    this.$body
      .find("#scan-reset-button")
      .on("click", () => this.reset());
  }

  bind_scan_input($input, callback) {
    $input.on("keydown", async (event) => {
      const is_submit_key =
        event.key === "Enter" ||
        event.key === "Tab" ||
        event.keyCode === 13 ||
        event.keyCode === 9;

      if (!is_submit_key) {
        return;
      }

      event.preventDefault();

      if (this.state.processing) {
        return;
      }

      await callback();
    });
  }

  clean_value(value) {
    return String(value || "")
      .replace(/[\r\n\t]/g, "")
      .trim();
  }

  escape(value) {
    return frappe.utils.escape_html(
      String(value || "")
    );
  }

  async handle_current_location() {
    const scan_value = this.clean_value(
      this.$current.val()
    );

    if (!scan_value) {
      this.focus_input(this.$current);
      return;
    }

    this.set_processing(true);
    this.show_processing("Đang kiểm tra vị trí hiện tại...");

    try {
      const response = await frappe.call({
        method:
          "htmp_mold.htmp_mold.page.quet_vi_tri_khuon.quet_vi_tri_khuon.get_location_scan",
        args: {
          scan_value,
          must_be_empty: 0,
        },
      });

      const location = response.message;

      this.state.vi_tri_hien_tai = location;

      this.$current
        .val(location.ma_vi_tri)
        .prop("disabled", true);

      this.$current_info
        .html(this.location_html(location))
        .show();

      this.set_step_done(1);
      this.activate_step(2);

      this.$new.prop("disabled", false);

      this.clear_result();
      this.focus_input(this.$new);
    } catch (error) {
      this.$current.val("");
      this.show_error(
        this.get_error_message(
          error,
          "Không thể kiểm tra vị trí hiện tại."
        )
      );
      this.focus_input(this.$current);
    } finally {
      this.set_processing(false);
    }
  }

  async handle_new_location() {
    const scan_value = this.clean_value(
      this.$new.val()
    );

    if (!scan_value) {
      this.focus_input(this.$new);
      return;
    }

    if (
      this.state.vi_tri_hien_tai &&
      scan_value.toUpperCase() ===
        String(
          this.state.vi_tri_hien_tai.ma_vi_tri
        ).toUpperCase()
    ) {
      this.$new.val("");
      this.show_error(
        "Vị trí hiện tại và vị trí chuyển đến không được giống nhau."
      );
      this.focus_input(this.$new);
      return;
    }

    this.set_processing(true);
    this.show_processing("Đang kiểm tra vị trí chuyển đến...");

    try {
      const response = await frappe.call({
        method:
          "htmp_mold.htmp_mold.page.quet_vi_tri_khuon.quet_vi_tri_khuon.get_location_scan",
        args: {
          scan_value,
          must_be_empty: 1,
        },
      });

      const location = response.message;

      if (
        location.name ===
        this.state.vi_tri_hien_tai.name
      ) {
        throw new Error(
          "Vị trí hiện tại và vị trí chuyển đến không được giống nhau."
        );
      }

      this.state.vi_tri_moi = location;

      this.$new
        .val(location.ma_vi_tri)
        .prop("disabled", true);

      this.$new_info
        .html(this.location_html(location))
        .show();

      this.set_step_done(2);
      this.activate_step(3);

      this.$mold.prop("disabled", false);

      this.clear_result();
      this.focus_input(this.$mold);
    } catch (error) {
      this.$new.val("");

      this.show_error(
        this.get_error_message(
          error,
          "Không thể kiểm tra vị trí chuyển đến."
        )
      );

      this.focus_input(this.$new);
    } finally {
      this.set_processing(false);
    }
  }

  async handle_mold_scan() {
    const mold_code = this.clean_value(
      this.$mold.val()
    );

    if (!mold_code) {
      this.focus_input(this.$mold);
      return;
    }

    if (
      !this.state.vi_tri_hien_tai ||
      !this.state.vi_tri_moi
    ) {
      this.show_error(
        "Chưa quét đủ vị trí hiện tại và vị trí chuyển đến."
      );
      this.reset();
      return;
    }

    this.set_processing(true);
    this.$mold.prop("disabled", true);

    this.show_processing(
      "Đang cập nhật vị trí khuôn..."
    );

    try {
      const response = await frappe.call({
        method:
          "htmp_mold.htmp_mold.page.quet_vi_tri_khuon.quet_vi_tri_khuon.move_mold_location",
        args: {
          vi_tri_hien_tai:
            this.state.vi_tri_hien_tai.name,
          vi_tri_moi:
            this.state.vi_tri_moi.name,
          ma_khuon_scan: mold_code,
        },
      });

      const result = response.message;

      this.set_step_done(3);
      this.show_success(result);

      if (
        navigator &&
        typeof navigator.vibrate === "function"
      ) {
        navigator.vibrate([150, 80, 150]);
      }

      setTimeout(() => {
        this.reset();
      }, 2500);
    } catch (error) {
      this.$mold
        .val("")
        .prop("disabled", false);

      this.activate_step(3);

      this.show_error(
        this.get_error_message(
          error,
          "Không thể cập nhật vị trí khuôn."
        )
      );

      this.focus_input(this.$mold);
    } finally {
      this.set_processing(false);
    }
  }

  location_html(location) {
    const occupant = location.occupied_mold;

    let occupant_html = "";

    if (occupant) {
      occupant_html = `
        <div>
          Khuôn tại vị trí:
          <strong>
            ${this.escape(
              occupant.ma_khuon || occupant.name
            )}
          </strong>
        </div>
      `;
    }

    return `
      <div>
        Mã vị trí:
        <strong>${this.escape(location.ma_vi_tri)}</strong>
      </div>

      <div>
        Mã kho:
        <strong>${this.escape(location.ma_kho || "-")}</strong>
      </div>

      <div>
        Khu vực:
        <strong>${this.escape(location.ten_vi_tri || "-")}</strong>
      </div>

      ${occupant_html}
    `;
  }

  show_success(result) {
    this.$result.html(`
      <div class="scan-message success">
        <div style="font-size: 20px; font-weight: 700;">
          ✓ Cập nhật thành công
        </div>

        <div>
          Khuôn:
          <strong>${this.escape(result.ma_khuon)}</strong>
        </div>

        <div>
          ${this.escape(result.vi_tri_cu)}
          →
          <strong>${this.escape(result.vi_tri_moi)}</strong>
        </div>

        <div>
          Kho:
          <strong>${this.escape(result.ma_kho || "-")}</strong>
          |
          Khu vực:
          <strong>
            ${this.escape(result.khu_vuc_vi_tri || "-")}
          </strong>
        </div>
      </div>
    `);

    frappe.show_alert(
      {
        message:
          `Đã chuyển khuôn ${result.ma_khuon} ` +
          `sang ${result.vi_tri_moi}`,
        indicator: "green",
      },
      3
    );
  }

  show_error(message) {
    this.$result.html(`
      <div class="scan-message error">
        <div style="font-size: 19px; font-weight: 700;">
          Không thể thực hiện
        </div>
        <div>${this.escape(message)}</div>
      </div>
    `);
  }

  show_processing(message) {
    this.$result.html(`
      <div class="scan-message processing">
        ${this.escape(message)}
      </div>
    `);
  }

  clear_result() {
    this.$result.empty();
  }

  get_error_message(error, fallback) {
    if (error && error.message) {
      return error.message;
    }

    if (
      error &&
      error._server_messages
    ) {
      try {
        const messages = JSON.parse(
          error._server_messages
        );

        if (messages.length) {
          const parsed = JSON.parse(messages[0]);

          return parsed.message || fallback;
        }
      } catch (parse_error) {
        console.error(parse_error);
      }
    }

    return fallback;
  }

  set_processing(value) {
    this.state.processing = Boolean(value);
  }

  set_step_done(step) {
    const $step = this.$body.find(
      `.scan-step[data-step="${step}"]`
    );

    $step
      .removeClass("active disabled")
      .addClass("done");
  }

  activate_step(step) {
    this.$body
      .find(".scan-step")
      .removeClass("active");

    const $step = this.$body.find(
      `.scan-step[data-step="${step}"]`
    );

    $step
      .removeClass("disabled")
      .addClass("active");
  }

  focus_input($input) {
    setTimeout(() => {
      $input.trigger("focus");
    }, 100);
  }

  reset() {
    this.state = {
      vi_tri_hien_tai: null,
      vi_tri_moi: null,
      processing: false,
    };

    this.$current
      .val("")
      .prop("disabled", false);

    this.$new
      .val("")
      .prop("disabled", true);

    this.$mold
      .val("")
      .prop("disabled", true);

    this.$current_info.hide().empty();
    this.$new_info.hide().empty();

    this.$body
      .find(".scan-step")
      .removeClass("active done")
      .addClass("disabled");

    this.$body
      .find('.scan-step[data-step="1"]')
      .removeClass("disabled")
      .addClass("active");

    this.clear_result();
    this.focus_input(this.$current);
  }
}	