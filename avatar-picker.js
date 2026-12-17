// avatar-picker.js — ملف إضافي كامل لاختيار صورة البروفايل وضغطها وحفظها

(function () {
  const MAX_SIZE = 256;
  const QUALITY = 0.72;
  const MAX_BASE64_LENGTH = 700000;
  const FALLBACK_STORAGE_KEY = "glitch_avatar_fallback_v1";

  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type || !file.type.startsWith("image/")) {
        reject(new Error("اختر ملف صورة صالح"));
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(1, MAX_SIZE / Math.max(img.width, img.height));
          const width = Math.max(1, Math.round(img.width * scale));
          const height = Math.max(1, Math.round(img.height * scale));

          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;

          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);

          const base64 = canvas.toDataURL("image/jpeg", QUALITY);
          if (base64.length > MAX_BASE64_LENGTH) {
            reject(new Error("الصورة كبيرة جداً بعد الضغط، اختر صورة أصغر"));
            return;
          }
          resolve(base64);
        };
        img.onerror = () => reject(new Error("تعذر قراءة الصورة"));
        img.src = reader.result;
      };
      reader.onerror = () => reject(new Error("تعذر فتح الملف"));
      reader.readAsDataURL(file);
    });
  }

  function applyPhotoEverywhere(photoUrl) {
    if (!photoUrl) return;
    if (window.GlitchAvatarStore && typeof window.GlitchAvatarStore.apply === "function") {
      window.GlitchAvatarStore.apply(photoUrl);
    }

    document.querySelectorAll("img").forEach((img) => {
      if (img.id === "glitch-picker-preview") return;
      const src = img.getAttribute("src") || "";
      const isAvatar =
        src.includes("googleusercontent.com") ||
        src.startsWith("data:image") ||
        img.dataset.glitchAvatar === "1" ||
        Boolean(img.closest("[data-avatar], .avatar, #userAvatar, #profileAvatar"));

      if (isAvatar) {
        img.src = photoUrl;
        img.dataset.glitchAvatar = "1";
      }
    });
  }

  async function saveAvatar(photoUrl) {
    if (window.GlitchAvatarStore && typeof window.GlitchAvatarStore.save === "function") {
      return await window.GlitchAvatarStore.save(photoUrl);
    }

    let savedLocally = false;
    let savedToCloud = false;

    try {
      localStorage.setItem(FALLBACK_STORAGE_KEY, photoUrl);
      savedLocally = true;
    } catch (_) {}

    if (window.firebase && window.firebase.apps && window.firebase.apps.length && window.firebase.auth && window.firebase.firestore) {
      const user = window.firebase.auth().currentUser;
      if (user && user.uid) {
        await window.firebase
          .firestore()
          .collection("users")
          .doc(user.uid)
          .set({ photoURL: photoUrl, updatedAt: new Date().toISOString() }, { merge: true });
        savedToCloud = true;
      }
    }

    return { savedToCloud, savedLocally };
  }

  function restoreSavedAvatar() {
    if (window.GlitchAvatarStore && typeof window.GlitchAvatarStore.load === "function") {
      window.GlitchAvatarStore.load();
      return;
    }

    try {
      const saved = localStorage.getItem(FALLBACK_STORAGE_KEY);
      if (saved) applyPhotoEverywhere(saved);
    } catch (_) {}
  }

  function buildPickerBar() {
    if (document.getElementById("glitch-picker-bar")) return;

    const bar = document.createElement("div");
    bar.id = "glitch-picker-bar";
    bar.style.cssText =
      "position:fixed;bottom:14px;right:14px;z-index:9999;display:flex;align-items:center;gap:8px;background:#111827;color:#f9fafb;padding:8px 12px;border-radius:10px;border:1px solid #374151;font-family:sans-serif;font-size:12px;box-shadow:0 6px 18px rgba(0,0,0,.35);";

    const label = document.createElement("label");
    label.textContent = "تغيير صورة البروفايل";
    label.htmlFor = "glitch-picker-input";
    label.style.cssText =
      "cursor:pointer;background:#2563eb;color:#fff;padding:6px 10px;border-radius:7px;font-weight:600;";

    const input = document.createElement("input");
    input.type = "file";
    input.id = "glitch-picker-input";
    input.accept = "image/*";
    input.style.display = "none";

    const preview = document.createElement("img");
    preview.id = "glitch-picker-preview";
    preview.alt = "معاينة";
    preview.style.cssText =
      "width:30px;height:30px;border-radius:50%;object-fit:cover;display:none;border:1px solid #60a5fa;";

    const status = document.createElement("span");
    status.id = "glitch-picker-status";
    status.textContent = "اختر صورة من جهازك";
    status.style.color = "#d1d5db";

    input.addEventListener("change", async () => {
      const file = input.files && input.files[0];
      if (!file) return;

      try {
        status.textContent = "جاري ضغط الصورة...";
        const compressed = await compressImageFile(file);

        preview.src = compressed;
        preview.style.display = "inline-block";
        applyPhotoEverywhere(compressed);

        const result = await saveAvatar(compressed);
        if (result.savedToCloud) {
          status.textContent = "تم الحفظ في الحساب";
        } else if (result.savedLocally) {
          status.textContent = "تم الحفظ وتثبيت الصورة";
        } else {
          status.textContent = "تم التحديث في الصفحة";
        }
      } catch (err) {
        status.textContent = err.message || "حدث خطأ أثناء معالجة الصورة";
      }
    });

    bar.append(label, input, preview, status);
    document.body.appendChild(bar);
  }

  function init() {
    buildPickerBar();
    restoreSavedAvatar();
    setTimeout(restoreSavedAvatar, 600);
    setTimeout(restoreSavedAvatar, 1800);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();