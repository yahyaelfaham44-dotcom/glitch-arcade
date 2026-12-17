// avatar-store.js — ملف مستقل لحفظ صورة البروفايل واسترجاعها بعد التحديث

(function () {
  const STORAGE_PREFIX = "glitch_avatar_v1_";

  function getUserKey(uid) {
    return STORAGE_PREFIX + (uid || "current_user");
  }

  function detectCurrentUid() {
    try {
      if (window.firebase && window.firebase.auth && window.firebase.auth().currentUser) {
        return window.firebase.auth().currentUser.uid;
      }
    } catch (_) {}

    if (window.App && window.App.user && window.App.user.uid) {
      return window.App.user.uid;
    }

    if (window.currentUser && window.currentUser.uid) {
      return window.currentUser.uid;
    }

    return "current_user";
  }

  function applyAvatarToDom(photoUrl) {
    if (!photoUrl) return;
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

  async function writeToFirestoreIfAvailable(photoUrl, uid) {
    // 1) محاولة عبر Firebase Compat إذا كانت متاحة
    if (window.firebase && window.firebase.apps && window.firebase.apps.length && window.firebase.firestore) {
      const authUser = window.firebase.auth && window.firebase.auth().currentUser;
      const targetUid = (authUser && authUser.uid) || uid;
      if (targetUid && targetUid !== "current_user") {
        await window.firebase
          .firestore()
          .collection("users")
          .doc(targetUid)
          .set({ photoURL: photoUrl, updatedAt: new Date().toISOString() }, { merge: true });
        return true;
      }
    }

    // 2) محاولة عبر دالة عامة قد يوفّرها كود الصفحة
    if (typeof window.saveUserPhotoURL === "function") {
      await window.saveUserPhotoURL(photoUrl);
      return true;
    }

    if (window.App && typeof window.App.updatePhotoURL === "function") {
      await window.App.updatePhotoURL(photoUrl);
      return true;
    }

    return false;
  }

  window.GlitchAvatarStore = {
    async save(photoUrl) {
      if (!photoUrl) return { savedToCloud: false, savedLocally: false };
      const uid = detectCurrentUid();
      let savedLocally = false;
      let savedToCloud = false;

      try {
        localStorage.setItem(getUserKey(uid), photoUrl);
        localStorage.setItem(getUserKey("current_user"), photoUrl);
        savedLocally = true;
      } catch (_) {}

      applyAvatarToDom(photoUrl);

      try {
        savedToCloud = await writeToFirestoreIfAvailable(photoUrl, uid);
      } catch (err) {
        console.warn("[avatarstore] تعذر الحفظ المباشر في Firestore: - avatar-store.js:93", err);
      }

      return { savedToCloud, savedLocally };
    },

    load() {
      const uid = detectCurrentUid();
      const saved =
        localStorage.getItem(getUserKey(uid)) ||
        localStorage.getItem(getUserKey("current_user"));
      if (saved) {
        applyAvatarToDom(saved);
      }
      return saved || null;
    },

    apply: applyAvatarToDom
  };

  // إعادة تطبيق الصورة بعد تحميل الصفحة وبعد أي مزامنة متأخرة للكود الأساسي
  function runRestoreCycle() {
    window.GlitchAvatarStore.load();
    setTimeout(() => window.GlitchAvatarStore.load(), 600);
    setTimeout(() => window.GlitchAvatarStore.load(), 1800);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", runRestoreCycle);
  } else {
    runRestoreCycle();
  }
})();