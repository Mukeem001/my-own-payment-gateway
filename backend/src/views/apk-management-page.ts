export const apkManagementPage = String.raw`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>APK File Management</title>
  <style>
    :root{font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#14212b;background:#f4f7fb;font-synthesis:none}
    *{box-sizing:border-box}
    body{margin:0;min-height:100vh;padding:36px 18px}
    main{max-width:980px;margin:0 auto}
    header{margin:0 0 24px}
    h1{font-size:clamp(25px,4vw,34px);letter-spacing:-.03em;margin:0 0 7px}
    .subtitle{color:#64748b;margin:0}
    .card{background:#fff;border:1px solid #e4eaf1;border-radius:16px;padding:24px;margin:16px 0;box-shadow:0 8px 26px #152b3b0a}
    h2{font-size:19px;margin:0 0 18px}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}
    label{display:block;font-size:13px;font-weight:650;margin-bottom:7px}
    input,textarea{width:100%;border:1px solid #cbd5e1;border-radius:9px;padding:11px 12px;font:inherit;color:inherit;background:#fff}
    input:focus,textarea:focus{outline:3px solid #2563eb24;border-color:#2563eb}
    input[type=file]{padding:8px;background:#f8fafc}
    textarea{min-height:88px;resize:vertical}
    .field{margin-bottom:15px}
    .wide{grid-column:1/-1}
    .help{font-size:12px;color:#64748b;margin:6px 0 0}
    button,.button{border:0;border-radius:9px;padding:11px 16px;background:#1769e0;color:white;font:inherit;font-weight:650;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center}
    button:disabled{opacity:.55;cursor:wait}
    .secondary{background:#edf3fb;color:#17416c}
    .danger{background:#fff0f0;color:#b42318;padding:8px 11px}
    .message{margin:14px 0 0;font-size:14px;color:#17633b;min-height:20px}
    .message.error{color:#b42318}
    .message.info{color:#64748b}
    .hidden{display:none!important}
    .release{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:center;padding:17px 0;border-top:1px solid #edf1f5}
    .release:first-child{border-top:0}
    .release-title{font-weight:700}
    .meta{font-size:13px;color:#64748b;margin-top:5px;line-height:1.55;overflow-wrap:anywhere}
    .badge{display:inline-block;font-size:11px;text-transform:uppercase;letter-spacing:.04em;border-radius:99px;background:#e8f7ed;color:#197344;padding:4px 8px;margin-left:7px}
    .badge.inactive{background:#eef2f6;color:#64748b}
    .actions{display:flex;gap:8px;align-items:center}
    .empty{color:#64748b;padding:12px 0}
    @media(max-width:620px){body{padding:24px 13px}.card{padding:18px}.grid{grid-template-columns:1fr;gap:0}.wide{grid-column:auto}.release{grid-template-columns:1fr}.actions{justify-content:flex-start}}
  </style>
</head>
<body>
  <main>
    <header>
      <h1>APK File Management</h1>
      <p class="subtitle">Publish and manage the app version used by the in-app updater.</p>
    </header>
    <section class="card" id="loginCard">
      <h2>Administrator access</h2>
      <form id="loginForm">
        <div class="field">
          <label for="password">Management password</label>
          <input id="password" type="password" autocomplete="current-password" required>
        </div>
        <button id="loginButton" type="submit">Unlock management</button>
      </form>
      <p class="message info" id="loginMessage" role="status"></p>
    </section>
    <section id="management" class="hidden">
      <section class="card">
        <h2>Publish a release</h2>
        <form id="releaseForm">
          <div class="grid">
            <div class="field">
              <label for="versionCode">Version code</label>
              <input id="versionCode" name="versionCode" type="number" min="1" step="1" required>
            </div>
            <div class="field">
              <label for="versionName">Version name</label>
              <input id="versionName" name="versionName" placeholder="1.0.12" pattern="(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)" required>
            </div>
            <div class="field wide">
              <label for="apkFile">APK file</label>
              <input id="apkFile" name="apkFile" type="file" accept=".apk,application/vnd.android.package-archive">
              <p class="help">Optional. Leave this empty for URL-only releases. A universal URL or both architecture URLs make this file unnecessary. Upload a universal APK only if you want the backend to host it. Maximum file size: 100 MB.</p>
            </div>
            <div class="field wide">
              <label for="updateUrl">Universal update URL</label>
              <input id="updateUrl" name="updateUrl" type="url" placeholder="https://example.com/universal.apk">
              <p class="help">Optional HTTPS URL for a universal APK. Architecture-specific URLs below take precedence. The URL is used as entered—make sure its APK version code matches this release.</p>
            </div>
            <div class="field">
              <label for="arm64UpdateUrl">ARM64 update URL</label>
              <input id="arm64UpdateUrl" name="arm64UpdateUrl" type="url" placeholder="https://example.com/arm64.apk">
            </div>
            <div class="field">
              <label for="armv7UpdateUrl">ARMv7 update URL</label>
              <input id="armv7UpdateUrl" name="armv7UpdateUrl" type="url" placeholder="https://example.com/armv7.apk">
              <p class="help">Architecture-specific URLs override the universal file or URL for their matching device. Use the same version code in the actual APK.</p>
            </div>
            <div class="field wide">
              <label for="notes">Release notes</label>
              <textarea id="notes" name="notes" maxlength="4000" placeholder="What changed in this version?"></textarea>
            </div>
          </div>
          <button id="publishButton" type="submit">Publish release</button>
          <button id="cancelEditButton" class="secondary hidden" type="button">Cancel URL edit</button>
          <p class="message" id="formMessage" role="status"></p>
        </form>
      </section>
      <section class="card">
        <h2>Release history</h2>
        <div id="releaseList"><p class="empty">Loading releases…</p></div>
      </section>
    </section>
  </main>
  <script>
    const state = { password: "", editingReleaseId: null };
    const loginCard = document.getElementById("loginCard");
    const management = document.getElementById("management");
    const loginMessage = document.getElementById("loginMessage");
    const formMessage = document.getElementById("formMessage");
    const passwordInput = document.getElementById("password");
    const releaseList = document.getElementById("releaseList");
    const releaseForm = document.getElementById("releaseForm");
    const publishButton = document.getElementById("publishButton");
    const cancelEditButton = document.getElementById("cancelEditButton");
    const versionCodeInput = document.getElementById("versionCode");
    const versionNameInput = document.getElementById("versionName");
    const apkFileInput = document.getElementById("apkFile");

    function showMessage(element, message, isError) {
      element.textContent = message;
      element.classList.toggle("error", Boolean(isError));
      element.classList.toggle("info", !isError);
    }

    async function api(path, options) {
      const headers = new Headers(options && options.headers ? options.headers : {});
      if (state.password) headers.set("x-apk-management-password", state.password);
      const response = await fetch(path, { ...options, headers });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        if (response.status === 401 || response.status === 429) {
          state.password = "";
          management.classList.add("hidden");
          loginCard.classList.remove("hidden");
          passwordInput.value = "";
        }
        throw new Error(result.error || "Request failed (" + response.status + ").");
      }
      return response.status === 204 ? null : response.json();
    }

    function formatBytes(bytes) {
      if (!bytes) return "URL only";
      if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
      return (bytes / (1024 * 1024)).toFixed(1) + " MB";
    }

    function addText(parent, tag, text, className) {
      const element = document.createElement(tag);
      element.textContent = text;
      if (className) element.className = className;
      parent.appendChild(element);
      return element;
    }

    function cancelUrlEdit() {
      state.editingReleaseId = null;
      releaseForm.reset();
      versionCodeInput.disabled = false;
      versionNameInput.disabled = false;
      apkFileInput.disabled = false;
      publishButton.textContent = "Publish release";
      cancelEditButton.classList.add("hidden");
      showMessage(formMessage, "", false);
    }

    function editReleaseUrls(apk) {
      state.editingReleaseId = apk.id;
      versionCodeInput.value = String(apk.versionCode);
      versionNameInput.value = apk.versionName;
      versionCodeInput.disabled = true;
      versionNameInput.disabled = true;
      apkFileInput.value = "";
      apkFileInput.disabled = true;
      document.getElementById("updateUrl").value = apk.updateUrl;
      document.getElementById("arm64UpdateUrl").value = apk.arm64UpdateUrl;
      document.getElementById("armv7UpdateUrl").value = apk.armv7UpdateUrl;
      document.getElementById("notes").value = apk.notes;
      publishButton.textContent = "Save URL changes";
      cancelEditButton.classList.remove("hidden");
      showMessage(formMessage, "Edit the URL fields, then save. No APK upload is needed. Architecture-specific URLs override the universal URL.", false);
      releaseForm.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    function renderReleases(apks) {
      releaseList.replaceChildren();
      if (!apks.length) {
        addText(releaseList, "p", "No releases have been published yet.", "empty");
        return;
      }
      apks.forEach(function (apk) {
        const row = document.createElement("article");
        row.className = "release";
        const details = document.createElement("div");
        const heading = document.createElement("div");
        heading.className = "release-title";
        heading.appendChild(document.createTextNode(apk.versionName + " (code " + apk.versionCode + ")"));
        const badge = document.createElement("span");
        badge.className = apk.isActive ? "badge" : "badge inactive";
        badge.textContent = apk.isActive ? "Active" : "Inactive";
        heading.appendChild(badge);
        details.appendChild(heading);
        const created = new Date(apk.createdAt);
        const dateText = Number.isNaN(created.getTime()) ? "Unknown date" : created.toLocaleString();
        addText(details, "div", (apk.fileName || "External update URL") + " · " + formatBytes(apk.fileSize) + " · " + dateText, "meta");
        if (apk.notes) addText(details, "div", apk.notes, "meta");
        const actions = document.createElement("div");
        actions.className = "actions";
        const edit = document.createElement("button");
        edit.className = "secondary";
        edit.type = "button";
        edit.textContent = "Edit URLs";
        edit.addEventListener("click", function () {
          editReleaseUrls(apk);
        });
        actions.appendChild(edit);
        if (apk.downloadUrl) {
          const link = document.createElement("a");
          link.className = "button secondary";
          link.href = apk.downloadUrl;
          link.textContent = "Download";
          link.rel = "noopener noreferrer";
          actions.appendChild(link);
        }
        const remove = document.createElement("button");
        remove.className = "danger";
        remove.type = "button";
        remove.textContent = "Delete";
        remove.addEventListener("click", async function () {
          if (!window.confirm("Delete release " + apk.versionName + "?")) return;
          remove.disabled = true;
          try {
            await api("/api/apk-management/apks/" + encodeURIComponent(apk.id), { method: "DELETE" });
            await loadReleases();
          } catch (error) {
            showMessage(formMessage, error.message, true);
            remove.disabled = false;
          }
        });
        actions.appendChild(remove);
        row.append(details, actions);
        releaseList.appendChild(row);
      });
    }

    async function loadReleases() {
      const result = await api("/api/apk-management/apks");
      renderReleases(result.apks);
    }

    document.getElementById("loginForm").addEventListener("submit", async function (event) {
      event.preventDefault();
      const button = document.getElementById("loginButton");
      button.disabled = true;
      state.password = passwordInput.value;
      showMessage(loginMessage, "Checking access…", false);
      try {
        await loadReleases();
        loginCard.classList.add("hidden");
        management.classList.remove("hidden");
        showMessage(loginMessage, "", false);
      } catch (error) {
        state.password = "";
        showMessage(loginMessage, error.message, true);
      } finally {
        button.disabled = false;
      }
    });

    releaseForm.addEventListener("submit", async function (event) {
      event.preventDefault();
      const file = apkFileInput.files[0];
      const updateUrl = document.getElementById("updateUrl").value.trim();
      const arm64UpdateUrl = document.getElementById("arm64UpdateUrl").value.trim();
      const armv7UpdateUrl = document.getElementById("armv7UpdateUrl").value.trim();
      if (!state.editingReleaseId && !file && !updateUrl && !arm64UpdateUrl && !armv7UpdateUrl) {
        showMessage(formMessage, "Choose an APK file or provide at least one HTTPS update URL.", true);
        return;
      }
      publishButton.disabled = true;
      showMessage(formMessage, state.editingReleaseId ? "Saving URL changes…" : "Publishing release…", false);
      try {
        if (state.editingReleaseId) {
          await api("/api/apk-management/apks/" + encodeURIComponent(state.editingReleaseId), {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              updateUrl,
              arm64UpdateUrl,
              armv7UpdateUrl,
              notes: document.getElementById("notes").value,
            }),
          });
          cancelUrlEdit();
          showMessage(formMessage, "Release URLs updated.", false);
        } else {
          const data = new FormData(releaseForm);
          const completeUrlCoverage = Boolean(updateUrl || (arm64UpdateUrl && armv7UpdateUrl));
          if (!file || completeUrlCoverage) data.delete("apkFile");
          await api("/api/apk-management/apks", { method: "POST", body: data });
          releaseForm.reset();
          showMessage(formMessage, "Release published and activated.", false);
        }
        await loadReleases();
      } catch (error) {
        showMessage(formMessage, error.message, true);
      } finally {
        publishButton.disabled = false;
      }
    });

    cancelEditButton.addEventListener("click", cancelUrlEdit);

    fetch("/api/apk-management/status")
      .then(function (response) {
        if (!response.ok) throw new Error("Could not check management configuration.");
        return response.json();
      })
      .then(function (status) {
        if (!status.configured) {
          document.getElementById("loginButton").disabled = true;
          showMessage(loginMessage, "Management is not configured. Set APK_MANAGEMENT_PASSWORD in the backend environment.", true);
        }
      })
      .catch(function (error) {
        showMessage(loginMessage, error.message, true);
      });
  </script>
</body>
</html>`;
