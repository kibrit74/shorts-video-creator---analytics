import React, { useState, useEffect } from "react";
import { VideoScript, AnalysisResult, VideoScene } from "./types";
import TrendList from "./components/TrendList";
import VideoPlayer from "./components/VideoPlayer";
import ExportModal from "./components/ExportModal";
import {
  applyCaptionPresetToScene,
  CAPTION_PRESETS,
  getCaptionPresetById,
  type CaptionPresetId,
} from "./caption-presets";
import { 
  Sparkles, 
  Film, 
  BarChart3, 
  FolderHeart, 
  Tv, 
  Plus, 
  Trash2, 
  Save, 
  Play, 
  Flame, 
  RefreshCw, 
  Lightbulb, 
  Clock, 
  Volume2, 
  ArrowRight,
  TrendingUp,
  Share2,
  CheckCircle,
  Hash,
  AlertCircle,
  Wand2,
  Languages,
  Download,
  ChevronDown,
  ChevronUp
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

const readFileAsDataUrl = (file: File): Promise<string> => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result || ""));
  reader.onerror = () => reject(new Error("Dosya okunamadı."));
  reader.readAsDataURL(file);
});

const getBase64FromDataUrl = (dataUrl: string) => dataUrl.includes(",")
  ? dataUrl.split(",").pop() || ""
  : dataUrl;

// Pre-seeded high quality initial script to ensure the user has something beautiful immediately
const INITIAL_SCRIPT: VideoScript = {
  title: "Zaman Yönetiminde Yapay Zeka Devrimi",
  description: "Yapay zeka araçlarıyla günde 2 saat kazanmanın sırları! ⚡ Bu tüyoları mutlaka kaydedin. #yapayzeka #verimlilik #shorts #faydalibilgiler #teknoloji #trend",
  soundMood: "Hızlı / Enerjik",
  scenes: [
    {
      sceneNumber: 1,
      duration: 4,
      subtitle: "GÜNDE 2 SAAT KAZANMAK İSTER MİSİNİZ?",
      narration: "Günde iki saat kazanmak ister misiniz? İşte hayatınızı değiştirecek yapay zeka sırrı.",
      visualDescription: "An energetic speaker or digital workspace glowing in neon light with sleek laptop screen, highly cinematic 4k resolution",
      searchQuery: "developer coding future workspace",
      transition: "zoom-in",
      subtitleStyle: "tiktok",
      subtitleColor: "#facc15",
      subtitleAnimation: "pop"
    },
    {
      sceneNumber: 2,
      duration: 4,
      subtitle: "TÜM TOPLANTILARI TEK TIKLA ÖZETLEYİN",
      narration: "Artık saatlerce süren toplantıları dinlemenize gerek yok. Tek bir tıkla tüm toplantı notlarınızı özetleyin.",
      visualDescription: "Clean minimalist digital document editor interface with summary highlighted, glowing elements",
      searchQuery: "finance business tech laptop",
      transition: "fade",
      subtitleStyle: "box",
      subtitleColor: "#ffffff",
      subtitleAnimation: "slide-up"
    },
    {
      sceneNumber: 3,
      duration: 4,
      subtitle: "MAİLLERİ SİZİN YERİNİZE O YAZSIN",
      narration: "Yapay zeka maillerinizi milisaniyeler içinde mükemmel bir tonda yanıtlar ve size zaman kazandırır.",
      visualDescription: "Close up workspace keyboard and smart digital assistant overlay icon",
      searchQuery: "coding laptop neon AI",
      transition: "slide-left",
      subtitleStyle: "neon",
      subtitleColor: "#67e8f9",
      subtitleAnimation: "typewriter"
    },
    {
      sceneNumber: 4,
      duration: 4,
      subtitle: "ŞİMDİ TAKİP ET, GERİ KALMA!",
      narration: "Bu tarz teknoloji tüyolarını kaçırmamak için hemen takip etmeyi unutmayın!",
      visualDescription: "Modern workspace or neon follow screen prompt with clean UI graphics",
      searchQuery: "motivation travel success",
      transition: "zoom-out",
      subtitleStyle: "tiktok",
      subtitleColor: "#facc15",
      subtitleAnimation: "bounce"
    }
  ]
};

const INITIAL_ANALYSIS: AnalysisResult = {
  score: 87,
  viralPotential: "Yüksek",
  retentionTip: "İlk 3 saniyedeki 'GÜNDE 2 SAAT KAZANMAK İSTER MİSİNİZ?' sorusu yüksek merak uyandırıyor. Metni ekranda sarı renk yapmak ve arkaya hızlı bir ritim eklemek izlenme süresini artıracaktır.",
  improvedTitle: [
    "🤖 Günde 2 Saat Kazandıran 3 Gizli Yapay Zeka Aracı",
    "Zamanınızı Çalan İşleri Yapay Zekaya Yaptırın!",
    "Herkesin Gizlediği En Sinsi Verimlilik Sırrı"
  ],
  recommendedHashtags: ["#yapayzeka", "#verimlilik", "#trendler", "#shortstr", "#teknolojitrendleri", "#girisimcilik"],
  optimalPostTime: "18:30 ve 21:15",
  feedbackText: "Başlık ve açıklama kancası çok güçlü. Altyazılar kısa ve dikey okuma alışkanlıklarına son derece uygun tasarlanmış. Algoritma bu videoyu teknoloji ve kişisel gelişim ilgililerine hızla önerecektir."
};

const SAVED_SCRIPT_DB_NAME = "viralstream_saved_content";
const SAVED_SCRIPT_STORE_NAME = "scripts";
const SAVED_SCRIPT_DB_VERSION = 1;

interface SavedScriptRecord {
  title: string;
  script: VideoScript;
  updatedAt: string;
}

const openSavedScriptDb = (): Promise<IDBDatabase> => new Promise((resolve, reject) => {
  if (!("indexedDB" in window)) {
    reject(new Error("Bu tarayıcı IndexedDB desteklemiyor."));
    return;
  }

  const request = indexedDB.open(SAVED_SCRIPT_DB_NAME, SAVED_SCRIPT_DB_VERSION);

  request.onupgradeneeded = () => {
    const db = request.result;
    if (!db.objectStoreNames.contains(SAVED_SCRIPT_STORE_NAME)) {
      db.createObjectStore(SAVED_SCRIPT_STORE_NAME, { keyPath: "title" });
    }
  };

  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error || new Error("IndexedDB açılamadı."));
});

const readSavedScriptsFromIndexedDb = async (): Promise<VideoScript[]> => {
  const db = await openSavedScriptDb();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(SAVED_SCRIPT_STORE_NAME, "readonly");
    const store = transaction.objectStore(SAVED_SCRIPT_STORE_NAME);
    const request = store.getAll();

    request.onsuccess = () => {
      const records = (request.result as SavedScriptRecord[])
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      resolve(records.map(record => record.script));
    };
    request.onerror = () => reject(request.error || new Error("Kayıtlar okunamadı."));
    transaction.oncomplete = () => db.close();
    transaction.onerror = () => {
      db.close();
      reject(transaction.error || new Error("Kayıtlar okunamadı."));
    };
  });
};

const saveScriptToIndexedDb = async (scriptToSave: VideoScript): Promise<void> => {
  const db = await openSavedScriptDb();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(SAVED_SCRIPT_STORE_NAME, "readwrite");
    const store = transaction.objectStore(SAVED_SCRIPT_STORE_NAME);
    store.put({
      title: scriptToSave.title,
      script: scriptToSave,
      updatedAt: new Date().toISOString(),
    } satisfies SavedScriptRecord);

    transaction.oncomplete = () => {
      db.close();
      resolve();
    };
    transaction.onerror = () => {
      db.close();
      reject(transaction.error || new Error("Kayıt tamamlanamadı."));
    };
  });
};

const deleteScriptFromIndexedDb = async (titleToDelete: string): Promise<void> => {
  const db = await openSavedScriptDb();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(SAVED_SCRIPT_STORE_NAME, "readwrite");
    const store = transaction.objectStore(SAVED_SCRIPT_STORE_NAME);
    store.delete(titleToDelete);

    transaction.oncomplete = () => {
      db.close();
      resolve();
    };
    transaction.onerror = () => {
      db.close();
      reject(transaction.error || new Error("Kayıt silinemedi."));
    };
  });
};

/**
 * localStorage'a kaydederken buyuk base64 medya verilerini cikarir.
 * Asil veri IndexedDB'de tutulur; localStorage sadece hafif yedek (meta veri) saklar.
 */
const stripMediaForLocalStorage = (script: VideoScript): VideoScript => ({
  ...script,
  scenes: script.scenes.map(scene => {
    const { audioBase64, imageBase64, ...rest } = scene as VideoScene & { imageBase64?: string };
    
    // Eger videoUrl veya imageUrl base64 iceren data URI ise bunlari da localStorage icin temizle
    if (rest.videoUrl && rest.videoUrl.startsWith("data:")) {
      rest.videoUrl = "";
    }
    if (rest.imageUrl && rest.imageUrl.startsWith("data:")) {
      rest.imageUrl = "";
    }
    if (rest.imageThumbUrl && rest.imageThumbUrl.startsWith("data:")) {
      rest.imageThumbUrl = "";
    }
    
    return rest;
  }),
});

export default function App() {
  const [activeTab, setActiveTab] = useState<"create" | "trends" | "analytics" | "my-content">("create");
  
  // Script States
  const [script, setScript] = useState<VideoScript>(INITIAL_SCRIPT);
  const [currentSceneIndex, setCurrentSceneIndex] = useState<number>(0);
  const [customTopic, setCustomTopic] = useState<string>("");
  const [platform, setPlatform] = useState<string>("TikTok");
  const [tone, setTone] = useState<string>("Heyecanlı");
  const [voiceType, setVoiceType] = useState<string>("Erkek");
  const [duration, setDuration] = useState<number>(20);
  const [isGeneratingScript, setIsGeneratingScript] = useState<boolean>(false);
  const [scriptSuccessMessage, setScriptSuccessMessage] = useState<string | null>(null);

  // Analytics States
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(INITIAL_ANALYSIS);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [pastViews, setPastViews] = useState<string>("");
  const [pastComments, setPastComments] = useState<string>("");

  // My Saved Content
  const [savedScripts, setSavedScripts] = useState<VideoScript[]>([]);
  const [isGeneratorOpen, setIsGeneratorOpen] = useState<boolean>(true);
  const [isVoiceStudioOpen, setIsVoiceStudioOpen] = useState<boolean>(false);

  // IndexedDB + localStorage integration for saved content
  useEffect(() => {
    const loadSavedScripts = async () => {
      try {
        const indexedDbScripts = await readSavedScriptsFromIndexedDb();
        if (indexedDbScripts.length > 0) {
          setSavedScripts(indexedDbScripts);
          try {
            localStorage.setItem("viralstream_scripts", JSON.stringify(indexedDbScripts.map(stripMediaForLocalStorage)));
          } catch (error: any) {
            if (error.name === "QuotaExceededError") {
              // Eskiden kalma cok buyuk base64 verileri varsa temizle ve tekrar dene
              localStorage.removeItem("viralstream_scripts");
              try {
                localStorage.setItem("viralstream_scripts", JSON.stringify(indexedDbScripts.map(stripMediaForLocalStorage)));
              } catch (retryError) {
                console.warn("localStorage yedegi temizlenmesine ragmen guncellenemedi; IndexedDB devrede.", retryError);
              }
            } else {
              console.warn("localStorage yedegi guncellenemedi; IndexedDB ana kayit olarak korunuyor.", error);
            }
          }
          return;
        }
      } catch (error) {
        console.warn("IndexedDB kayıtları okunamadı, localStorage deneniyor.", error);
      }

      const saved = localStorage.getItem("viralstream_scripts");
      if (saved) {
        try {
          const localScripts = JSON.parse(saved) as VideoScript[];
          setSavedScripts(localScripts);
          await Promise.all(localScripts.map(item => saveScriptToIndexedDb(item)));
          return;
        } catch (e) {
          console.error("Kayıtlı senaryolar yüklenemedi", e);
        }
      }

      const defaultList = [INITIAL_SCRIPT];
      try {
        localStorage.setItem("viralstream_scripts", JSON.stringify(defaultList));
      } catch (error) {
        console.warn("Varsayılan localStorage yedeği oluşturulamadı.", error);
      }
      setSavedScripts(defaultList);
      await saveScriptToIndexedDb(INITIAL_SCRIPT).catch(() => undefined);
    };

    loadSavedScripts();
  }, []);

  const saveScriptToStorage = async (scriptToSave: VideoScript) => {
    const updated = [...savedScripts.filter(s => s.title !== scriptToSave.title), scriptToSave];
    setSavedScripts(updated);
    let localBackupSaved = true;
    try {
      // Buyuk base64 medya verilerini localStorage'dan cikar, sadece meta veriyi yedekle
      localStorage.setItem("viralstream_scripts", JSON.stringify(updated.map(stripMediaForLocalStorage)));
    } catch (error: any) {
      if (error.name === "QuotaExceededError") {
        localStorage.removeItem("viralstream_scripts");
        try {
          localStorage.setItem("viralstream_scripts", JSON.stringify(updated.map(stripMediaForLocalStorage)));
        } catch (retryError) {
          localBackupSaved = false;
          console.warn("localStorage temizlenmesine ragmen yedeklenemedi; IndexedDB kullanilacak.", retryError);
        }
      } else {
        localBackupSaved = false;
        console.warn("localStorage yedeği kaydedilemedi; büyük medya dosyaları için IndexedDB kullanılacak.", error);
      }
    }
    try {
      await saveScriptToIndexedDb(scriptToSave);
      setScriptSuccessMessage(localBackupSaved
        ? "Sahneler IndexedDB'ye başarıyla kaydedildi!"
        : "Sahneler IndexedDB'ye kaydedildi; büyük dosya olduğu için tarayıcı yedeği atlandı.");
    } catch (error) {
      console.warn("IndexedDB kaydı başarısız oldu.", error);
      setScriptSuccessMessage(localBackupSaved
        ? "Sahneler tarayıcı yedeğine kaydedildi; IndexedDB kaydı tamamlanamadı."
        : "Kayıt tamamlanamadı. Dosyalar çok büyük olabilir; daha kısa ses veya daha küçük görsel deneyin.");
    }
    setTimeout(() => setScriptSuccessMessage(null), 3000);
  };

  const deleteScriptFromStorage = async (titleToDelete: string) => {
    const updated = savedScripts.filter(s => s.title !== titleToDelete);
    setSavedScripts(updated);
    try {
      localStorage.setItem("viralstream_scripts", JSON.stringify(updated));
    } catch (error) {
      console.warn("localStorage yedeği güncellenemedi.", error);
    }
    await deleteScriptFromIndexedDb(titleToDelete).catch((error) => {
      console.warn("IndexedDB kaydı silinemedi.", error);
    });
  };

  // Voiceover States
  const [voiceLanguage, setVoiceLanguage] = useState<string>("tr-TR");
  const [voiceTone, setVoiceTone] = useState<string>("Bilgilendirici");
  const [voiceActor, setVoiceActor] = useState<string>("Aoede");
  const [isGeneratingVoiceover, setIsGeneratingVoiceover] = useState<boolean>(false);
  const [isExportOpen, setIsExportOpen] = useState<boolean>(false);
  const [refreshingSceneIndex, setRefreshingSceneIndex] = useState<number | null>(null);
  const [generatingSceneImageIndex, setGeneratingSceneImageIndex] = useState<number | null>(null);
  const [generatingSceneVideoIndex, setGeneratingSceneVideoIndex] = useState<number | null>(null);
  const [refreshingSceneVideoIndex, setRefreshingSceneVideoIndex] = useState<number | null>(null);

  const handleGenerateVoiceover = async () => {
    setIsGeneratingVoiceover(true);
    setScriptSuccessMessage(null);
    try {
      const updatedScenes = [...script.scenes];
      
      for (let i = 0; i < updatedScenes.length; i++) {
        const scene = updatedScenes[i];
        
        const response = await fetch("/api/generate-voiceover", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: scene.narration,
            language: voiceLanguage,
            tone: voiceTone,
            voiceName: voiceActor
          })
        });

        if (!response.ok) {
          throw new Error(`Saniye ${scene.sceneNumber} seslendirilirken hata oluştu.`);
        }

        const data = await response.json();
        if (data && data.audio) {
          updatedScenes[i] = {
            ...scene,
            audioBase64: data.audio,
            audioMimeType: data.mimeType || "audio/wav",
            audioSource: "tts",
            audioName: "AI seslendirme"
          };
        }
      }

      setScript({
        ...script,
        scenes: updatedScenes
      });
      setScriptSuccessMessage("Tüm sahneler için stüdyo kalitesinde yapay zeka seslendirmeleri oluşturuldu!");
      setTimeout(() => setScriptSuccessMessage(null), 4000);
    } catch (error: any) {
      console.error(error);
      alert(error.message || "Yapay zeka seslendirmesi oluşturulurken hata oluştu.");
    } finally {
      setIsGeneratingVoiceover(false);
    }
  };

  // Generate Script via API
  const handleGenerateScript = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!customTopic.trim()) return;

    setIsGeneratingScript(true);
    setScriptSuccessMessage(null);
    try {
      const response = await fetch("/api/generate-script", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: customTopic,
          platform,
          tone,
          voiceType,
          duration
        })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const detailedMsg = errorData.details || errorData.error || "Senaryo oluşturulurken sunucu hatası gerçekleşti.";
        throw new Error(detailedMsg);
      }

      const data = await response.json();
      if (data && data.scenes) {
        const scriptedWithCaptionPresets: VideoScript = {
          ...data,
          scenes: data.scenes.map((scene: VideoScript["scenes"][number], index: number) => {
            const presetId: CaptionPresetId = index === 0 ? "hook-bold" : "story-clean";
            return applyCaptionPresetToScene(
              {
                ...scene,
                captionPresetId: presetId,
              },
              presetId,
              { isHook: index === 0 || scene.sceneNumber === 1 },
            );
          }),
        };

        setScript(scriptedWithCaptionPresets);
        setCurrentSceneIndex(0);
        setScriptSuccessMessage("Yapay zeka senaryonuzu ve stok görsel eşleşmelerini başarıyla hazırladı!");
        setTimeout(() => setScriptSuccessMessage(null), 4000);
        
        // Auto run an initial analysis for the new script
        handleRunAnalysis(scriptedWithCaptionPresets);
      }
    } catch (err: any) {
      console.error(err);
      alert(err.message || "Yapay zeka senaryo üretemedi.");
    } finally {
      setIsGeneratingScript(false);
    }
  };

  // Run Engagement Analysis via API
  const handleRunAnalysis = async (scriptToAnalyze: VideoScript = script) => {
    setIsAnalyzing(true);
    try {
      const response = await fetch("/api/analyze-engagement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoTitle: scriptToAnalyze.title,
          description: scriptToAnalyze.description,
          pastViews,
          pastComments,
          targetPlatform: platform
        })
      });

      if (!response.ok) {
        throw new Error("Analiz gerçekleştirilirken sunucu hatası oluştu.");
      }

      const data = await response.json();
      setAnalysisResult(data);
    } catch (err: any) {
      console.error(err);
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Selected Trend Callback from TrendList
  const handleSelectTrend = (trendTitle: string, suggestedPlatform: string) => {
    setCustomTopic(trendTitle);
    setPlatform(suggestedPlatform);
    setActiveTab("create");
    // Scroll smoothly to generator form
    const formElement = document.getElementById("generator-form-section");
    if (formElement) {
      formElement.scrollIntoView({ behavior: "smooth" });
    }
  };

  // Inline scene field change handler
  const handleSceneFieldChange = (index: number, field: keyof VideoScene, value: VideoScene[keyof VideoScene]) => {
    const updatedScenes = [...script.scenes];
    updatedScenes[index] = {
      ...updatedScenes[index],
      [field]: value
    };
    setScript({
      ...script,
      scenes: updatedScenes
    });
  };

  const handleUploadSceneImage = async (index: number, event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alert("Lütfen JPG, PNG veya WebP gibi bir görsel dosyası seçin.");
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      const updatedScenes = [...script.scenes];
      updatedScenes[index] = {
        ...updatedScenes[index],
        imageUrl: dataUrl,
        imageThumbUrl: dataUrl,
        imageSource: "Yüklenen Görsel",
        imageAuthor: file.name,
        imagePageUrl: "",
        imageScale: 1,
        imagePositionX: 0,
        imagePositionY: 0,
        mediaType: "image"
      };

      setScript({
        ...script,
        scenes: updatedScenes
      });
    } catch (error: any) {
      alert(error.message || "Görsel eklenirken bir hata oluştu.");
    }
  };

  const handleUploadSceneVideo = async (index: number, event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("video/")) {
      alert("Lütfen MP4, WebM veya AVI gibi bir video dosyası seçin.");
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      const updatedScenes = [...script.scenes];
      updatedScenes[index] = {
        ...updatedScenes[index],
        videoUrl: dataUrl,
        videoSource: "Yüklenen Video",
        videoAuthor: file.name,
        videoPageUrl: "",
        mediaType: "video"
      };

      setScript({
        ...script,
        scenes: updatedScenes
      });
    } catch (error: any) {
      alert(error.message || "Video eklenirken bir hata oluştu.");
    }
  };

  const handleUploadSceneAudio = async (index: number, event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("audio/")) {
      alert("Lütfen MP3, WAV, M4A veya benzeri bir ses dosyası seçin.");
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      const updatedScenes = [...script.scenes];
      updatedScenes[index] = {
        ...updatedScenes[index],
        audioBase64: getBase64FromDataUrl(dataUrl),
        audioMimeType: file.type || "audio/mpeg",
        audioSource: "upload",
        audioName: file.name
      };

      setScript({
        ...script,
        scenes: updatedScenes
      });
    } catch (error: any) {
      alert(error.message || "Ses eklenirken bir hata oluştu.");
    }
  };

  const handleResetSceneImageFraming = (index: number) => {
    const updatedScenes = [...script.scenes];
    updatedScenes[index] = {
      ...updatedScenes[index],
      imageScale: 1,
      imagePositionX: 0,
      imagePositionY: 0
    };

    setScript({
      ...script,
      scenes: updatedScenes
    });
  };

  const handleSceneCaptionPresetChange = (index: number, presetId: CaptionPresetId) => {
    const updatedScenes = [...script.scenes];
    updatedScenes[index] = applyCaptionPresetToScene(
      {
        ...updatedScenes[index],
        captionPresetId: presetId,
      },
      presetId,
      { isHook: index === 0 || updatedScenes[index].sceneNumber === 1 },
    );

    setScript({
      ...script,
      scenes: updatedScenes
    });
  };

  const handleRefreshSceneImage = async (index: number) => {
    const scene = script.scenes[index];
    if (!scene?.searchQuery.trim()) {
      alert("Görsel aramak için önce stok arama kelimesi yazın.");
      return;
    }

    setRefreshingSceneIndex(index);
    try {
      const response = await fetch("/api/stock-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          query: scene.searchQuery,
          subtitle: scene.subtitle,
          narration: scene.narration,
          visualDescription: scene.visualDescription,
          sceneNumber: scene.sceneNumber,
          refreshSeed: Date.now(),
          excludeUrl: scene.imageUrl
        })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || "Bu sahne için uygun stok görsel bulunamadı.");
      }

      const image = await response.json();
      const updatedScenes = [...script.scenes];
      updatedScenes[index] = {
        ...updatedScenes[index],
        imageUrl: image.imageUrl,
        imageThumbUrl: image.imageThumbUrl,
        imageSource: image.imageSource,
        imageAuthor: image.imageAuthor,
        imagePageUrl: image.imagePageUrl,
        searchQuery: image.query || updatedScenes[index].searchQuery,
        mediaType: "image"
      };

      setScript({
        ...script,
        scenes: updatedScenes
      });
    } catch (error: any) {
      alert(error.message || "Görsel yenilenirken bir hata oluştu.");
    } finally {
      setRefreshingSceneIndex(null);
    }
  };

  const handleGenerateSceneImage = async (index: number) => {
    const scene = script.scenes[index];
    if (!scene?.searchQuery.trim()) {
      alert("AI görsel üretmek için önce stok arama kelimesi yazın.");
      return;
    }

    setGeneratingSceneImageIndex(index);
    try {
      const response = await fetch("/api/generate-scene-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: scene.searchQuery,
          visualDescription: scene.visualDescription,
          subtitle: scene.subtitle,
          narration: scene.narration
        })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || "AI görsel üretilemedi.");
      }

      const image = await response.json();
      const updatedScenes = [...script.scenes];
      updatedScenes[index] = {
        ...updatedScenes[index],
        imageUrl: image.imageUrl,
        imageThumbUrl: image.imageThumbUrl,
        imageSource: image.imageSource,
        imageAuthor: image.imageAuthor,
        imagePageUrl: image.imagePageUrl,
        searchQuery: image.query || updatedScenes[index].searchQuery,
        mediaType: "image"
      };

      setScript({
        ...script,
        scenes: updatedScenes
      });
    } catch (error: any) {
      alert(error.message || "AI görsel üretilirken bir hata oluştu.");
    } finally {
      setGeneratingSceneImageIndex(null);
    }
  };

  const handleRefreshSceneVideo = async (index: number) => {
    const scene = script.scenes[index];
    if (!scene?.searchQuery.trim()) {
      alert("Video aramak için önce stok arama kelimesi yazın.");
      return;
    }

    setRefreshingSceneVideoIndex(index);
    try {
      const response = await fetch("/api/stock-video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          query: scene.searchQuery,
          subtitle: scene.subtitle,
          narration: scene.narration,
          visualDescription: scene.visualDescription,
          sceneNumber: scene.sceneNumber,
          refreshSeed: Date.now(),
          excludeUrl: scene.videoUrl
        })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || "Bu sahne için uygun stok video bulunamadı.");
      }

      const video = await response.json();
      const updatedScenes = [...script.scenes];
      updatedScenes[index] = {
        ...updatedScenes[index],
        videoUrl: video.videoUrl,
        imageUrl: video.imageUrl, // also set thumbnail
        imageThumbUrl: video.imageThumbUrl,
        videoSource: video.videoSource,
        videoAuthor: video.videoAuthor,
        videoPageUrl: video.videoPageUrl,
        searchQuery: video.query || updatedScenes[index].searchQuery,
        mediaType: "video"
      };

      setScript({
        ...script,
        scenes: updatedScenes
      });
    } catch (error: any) {
      alert(error.message || "Video yenilenirken bir hata oluştu.");
    } finally {
      setRefreshingSceneVideoIndex(null);
    }
  };

  const handleGenerateSceneVideo = async (index: number) => {
    const scene = script.scenes[index];
    if (!scene?.searchQuery.trim()) {
      alert("AI video üretmek için önce stok arama kelimesi yazın.");
      return;
    }

    setGeneratingSceneVideoIndex(index);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 12 * 60 * 1000);

    try {
      const response = await fetch("/api/generate-scene-video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          query: scene.searchQuery,
          visualDescription: scene.visualDescription,
          subtitle: scene.subtitle,
          narration: scene.narration,
          sceneNumber: scene.sceneNumber
        })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || "AI video üretilemedi.");
      }

      const video = await response.json();
      const updatedScenes = [...script.scenes];
      updatedScenes[index] = {
        ...updatedScenes[index],
        videoUrl: video.videoUrl,
        imageUrl: video.imageUrl || updatedScenes[index].imageUrl,
        imageThumbUrl: video.imageThumbUrl || updatedScenes[index].imageThumbUrl,
        videoSource: video.videoSource,
        videoAuthor: video.videoAuthor,
        videoPageUrl: video.videoPageUrl,
        searchQuery: video.query || updatedScenes[index].searchQuery,
        mediaType: "video"
      };

      setScript({
        ...script,
        scenes: updatedScenes
      });
    } catch (error: any) {
      const message = error?.name === "AbortError"
        ? "AI video üretimi 12 dakika içinde tamamlanmadı. Vertex/Veo yoğun olabilir; biraz sonra tekrar deneyin."
        : (error.message || "AI video üretilirken bir hata oluştu.");
      alert(message);
    } finally {
      window.clearTimeout(timeoutId);
      setGeneratingSceneVideoIndex(null);
    }
  };

  // Add scene dynamically
  const handleAddScene = () => {
    const newSceneNumber = script.scenes.length + 1;
    const defaultPreset = getCaptionPresetById("story-clean");
    const newScene = {
      sceneNumber: newSceneNumber,
      duration: 4,
      subtitle: "Yeni altyazı metni ekleyin",
      narration: "Yapay zekanın okuyacağı seslendirme metnini buraya yazın.",
      visualDescription: "Stock photo keyword prompt",
      searchQuery: "future tech neon motivation",
      transition: "fade",
      captionPresetId: defaultPreset.id,
      subtitleStyle: defaultPreset.subtitleStyle,
      subtitleColor: defaultPreset.subtitleColor,
      subtitleFont: defaultPreset.subtitleFont,
      subtitleAnimation: defaultPreset.subtitleAnimation
    };
    setScript({
      ...script,
      scenes: [...script.scenes, newScene]
    });
    setCurrentSceneIndex(script.scenes.length);
  };

  // Delete scene dynamically
  const handleDeleteScene = (index: number) => {
    if (script.scenes.length <= 1) {
      alert("En az bir sahne bulunmalıdır.");
      return;
    }
    const updatedScenes = script.scenes.filter((_, idx) => idx !== index).map((s, idx) => ({
      ...s,
      sceneNumber: idx + 1
    }));
    setScript({
      ...script,
      scenes: updatedScenes
    });
    setCurrentSceneIndex(Math.max(0, index - 1));
  };

  return (
    <div className="bg-[#0F0F12] text-slate-100 min-h-screen flex flex-col font-sans selection:bg-indigo-500 selection:text-white">
      {/* Top Header Bar */}
      <header className="h-16 border-b border-white/10 flex items-center justify-between px-6 bg-[#16161D] shrink-0 sticky top-0 z-40">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-tr from-cyan-500 via-indigo-500 to-fuchsia-500 rounded-lg flex items-center justify-center shadow-lg shadow-cyan-500/20">
            <svg className="w-5 h-5 text-white animate-pulse" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"></path>
            </svg>
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-white flex items-center gap-2">
              ViralStream AI 
              <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">LİTE</span>
            </h1>
            <p className="text-[10px] text-slate-400">Yapay Zeka Destekli Dikey Video Üretim & Analiz İstasyonu</p>
          </div>
        </div>

        <div className="flex items-center gap-6">
          <div className="hidden md:flex items-center gap-2 bg-white/5 px-3 py-1.5 rounded-full border border-white/10">
            <span className="text-[10px] font-extrabold text-cyan-400 tracking-wider">PREMIUM AKTİF</span>
            <div className="w-1 h-1 bg-white/30 rounded-full"></div>
            <span className="text-[10px] text-slate-400">Sınırsız Video Üretimi</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-indigo-600 border border-white/20 flex items-center justify-center text-xs font-bold text-white shadow-inner">
              AI
            </div>
            <span className="text-xs font-semibold text-slate-300 hidden sm:inline">kibrit74@gmail.com</span>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
        
        {/* Sidebar Navigation */}
        <aside className="w-full md:w-64 border-b md:border-b-0 md:border-r border-white/5 bg-[#121218] p-4 flex flex-col gap-2 shrink-0">
          <nav className="flex flex-row md:flex-col gap-1 overflow-x-auto md:overflow-x-visible pb-2 md:pb-0">
            <button
              id="tab-create-btn"
              onClick={() => setActiveTab("create")}
              className={`w-full px-4 py-2.5 rounded-lg flex items-center gap-3 transition-all text-xs font-semibold whitespace-nowrap cursor-pointer ${
                activeTab === "create" 
                  ? "bg-white/10 text-white shadow-inner border-l-4 border-cyan-500" 
                  : "text-slate-400 hover:bg-white/5 hover:text-white"
              }`}
            >
              <Film className="w-4 h-4 text-cyan-400" />
              <span>Yeni Video Üret</span>
            </button>

            <button
              id="tab-trends-btn"
              onClick={() => setActiveTab("trends")}
              className={`w-full px-4 py-2.5 rounded-lg flex items-center gap-3 transition-all text-xs font-semibold whitespace-nowrap cursor-pointer ${
                activeTab === "trends" 
                  ? "bg-white/10 text-white shadow-inner border-l-4 border-indigo-500" 
                  : "text-slate-400 hover:bg-white/5 hover:text-white"
              }`}
            >
              <Flame className="w-4 h-4 text-orange-400 animate-bounce" />
              <span>Viral Trend Keşfi</span>
            </button>

            <button
              id="tab-analytics-btn"
              onClick={() => setActiveTab("analytics")}
              className={`w-full px-4 py-2.5 rounded-lg flex items-center gap-3 transition-all text-xs font-semibold whitespace-nowrap cursor-pointer ${
                activeTab === "analytics" 
                  ? "bg-white/10 text-white shadow-inner border-l-4 border-fuchsia-500" 
                  : "text-slate-400 hover:bg-white/5 hover:text-white"
              }`}
            >
              <BarChart3 className="w-4 h-4 text-fuchsia-400" />
              <span>Algoritma Analiz Aracı</span>
            </button>

            <button
              id="tab-my-content-btn"
              onClick={() => setActiveTab("my-content")}
              className={`w-full px-4 py-2.5 rounded-lg flex items-center gap-3 transition-all text-xs font-semibold whitespace-nowrap cursor-pointer ${
                activeTab === "my-content" 
                  ? "bg-white/10 text-white shadow-inner border-l-4 border-emerald-500" 
                  : "text-slate-400 hover:bg-white/5 hover:text-white"
              }`}
            >
              <FolderHeart className="w-4 h-4 text-emerald-400" />
              <span>Senaryo Kütüphanem ({savedScripts.length})</span>
            </button>
          </nav>

          {/* Active Campaign Box in Sidebar */}
          <div className="mt-auto hidden md:block">
            <div className="bg-gradient-to-br from-indigo-950/50 to-fuchsia-950/50 p-4 rounded-xl border border-indigo-500/20 shadow-md">
              <div className="flex items-center gap-1.5 text-xs text-indigo-400 font-extrabold uppercase tracking-wider mb-1.5">
                <Lightbulb className="w-4 h-4 text-yellow-400 fill-yellow-400/20" />
                Haftalık Trend Analizi
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                "Zaman Yönetimi Tüyoları" ve "Günlük Kahve Ritüelleri" başlıkları bugün Türkiye genelinde <span className="text-amber-400 font-bold">%42 artış</span> gösterdi. Bu temalarda dikey video üretimi önerilir.
              </p>
            </div>
          </div>
        </aside>

        {/* Content Wrapper Section */}
        <main className="flex-1 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden bg-[#0A0A0F] p-4 lg:p-6 gap-6">
          
          {/* Left Column: Phone Simulator & Subtitles Sync */}
          <section className="w-full lg:w-[320px] shrink-0 bg-zinc-900/40 border border-white/5 rounded-2xl p-5 flex flex-col items-center justify-start gap-4">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest text-center">
              DİKEY EKRAN SİMÜLASYONU
            </h3>
            
            <VideoPlayer 
              script={script} 
              currentSceneIndex={currentSceneIndex} 
              onSceneChange={(index) => setCurrentSceneIndex(index)} 
              onSceneFieldChange={handleSceneFieldChange}
            />

            <div className="w-full pt-4 border-t border-zinc-800/80 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider">Video Bilgileri</span>
                <span className="text-[11px] text-zinc-300 font-semibold bg-zinc-800 px-2 py-0.5 rounded">
                  {script.scenes.length} Sahne
                </span>
              </div>
              
              <div className="text-[11px] space-y-1 bg-zinc-950/40 p-2.5 rounded-lg border border-zinc-800/50">
                <p className="text-zinc-300 font-medium">
                  <span className="text-zinc-500">Ses tonu:</span> {script.soundMood || "Ritmik / Motivasyonel"}
                </p>
                <p className="text-zinc-400 line-clamp-2">
                  <span className="text-zinc-500">Açıklama:</span> {script.description}
                </p>
              </div>

              <button
                id="export-video-btn"
                onClick={() => setIsExportOpen(true)}
                className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-cyan-600 via-indigo-600 to-fuchsia-600 hover:opacity-95 text-white py-3 px-3 rounded-xl text-xs font-extrabold transition-all shadow-lg hover:shadow-indigo-500/10 active:scale-95 cursor-pointer"
              >
                <Download className="w-4 h-4 text-white animate-bounce" />
                Videoyu Dışa Aktar (.MP4 / WEBM)
              </button>

              <div className="flex gap-2">
                <button
                  id="save-script-btn"
                  onClick={() => saveScriptToStorage(script)}
                  className="flex-1 flex items-center justify-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 py-2.5 px-3 rounded-xl text-xs font-bold transition-all border border-zinc-700/50 active:scale-95 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5 text-emerald-400" />
                  Sahneleri Kaydet
                </button>
                
                <button
                  id="trigger-analytics-inline"
                  onClick={() => {
                    setActiveTab("analytics");
                    handleRunAnalysis();
                  }}
                  className="bg-indigo-650 hover:bg-indigo-600 text-white p-2.5 rounded-xl border border-indigo-500/30 transition-all flex items-center justify-center active:scale-95 cursor-pointer"
                  title="Algoritma Analizine Gönder"
                >
                  <BarChart3 className="w-4 h-4 text-indigo-300" />
                </button>
              </div>

              {scriptSuccessMessage && (
                <div className="bg-emerald-950/50 border border-emerald-900/50 p-2.5 rounded-lg text-[11px] text-emerald-400 font-medium flex items-center gap-2 animate-fade-in">
                  <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                  {scriptSuccessMessage}
                </div>
              )}
            </div>
          </section>

          {/* Right Column: Workspaces based on activeTab */}
          <section className="flex-1 flex flex-col overflow-y-auto lg:overflow-hidden bg-[#0F0F12]/80 border border-white/5 rounded-2xl p-4 lg:p-6">
            
            {/* Quick Tutorial Bar */}
            <div className="bg-gradient-to-r from-indigo-950/40 via-zinc-900/60 to-purple-950/40 border border-indigo-500/20 p-3.5 rounded-xl mb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                <span className="flex h-2.5 w-2.5 relative shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-cyan-500"></span>
                </span>
                <span className="text-zinc-200">
                  💡 <strong>Kendi konunuzla video üretmek için:</strong> Sol menüden <strong className="text-cyan-400">"Yeni Video Üret"</strong> sekmesine geçin ve <strong className="text-indigo-400">"Video Konusu (YAZMA ALANI)"</strong> kısmına fikrinizi yazıp üretin!
                </span>
              </div>
              {activeTab !== "create" && (
                <button
                  onClick={() => {
                    setActiveTab("create");
                    setTimeout(() => {
                      const el = document.getElementById("topic-input");
                      if (el) {
                        el.focus();
                        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }
                    }, 150);
                  }}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white border border-indigo-400/30 px-3.5 py-1.5 rounded-lg text-[10px] font-bold transition-all whitespace-nowrap cursor-pointer active:scale-95 shadow-md shadow-indigo-950/50"
                >
                  Beni Oraya Götür 🚀
                </button>
              )}
            </div>

            <AnimatePresence mode="wait">
              
              {/* TAB 1: Create New Video */}
              {activeTab === "create" && (
                <motion.div
                  key="create-tab"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-6 lg:overflow-y-auto flex-1 pr-1"
                >
                  {/* Topic Prompt Generator Section */}
                  <div id="generator-form-section" className="bg-zinc-900/50 border border-zinc-800/80 rounded-2xl p-5">
                    <div 
                      onClick={() => setIsGeneratorOpen(!isGeneratorOpen)}
                      className="flex items-center justify-between cursor-pointer select-none"
                    >
                      <div className="flex-1 pr-4">
                        <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
                          <Sparkles className="w-5 h-5 text-indigo-400 animate-pulse" />
                          Yapay Zeka Video Konseptini Belirleyin
                        </h2>
                        {isGeneratorOpen && (
                          <p className="text-xs text-slate-400 mt-1">
                            Aklınızdaki fikri veya konuyu yazın. Yapay zeka dikey video algoritmasına en uygun senaryoyu ve stok görselleri sizin için eşleştirecektir.
                          </p>
                        )}
                      </div>
                      <button 
                        type="button"
                        className="text-zinc-400 hover:text-white p-1.5 rounded-lg bg-zinc-950/40 border border-white/5 transition-colors shrink-0 cursor-pointer"
                      >
                        {isGeneratorOpen ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>
                    </div>

                    <AnimatePresence initial={false}>
                      {isGeneratorOpen && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2, ease: "easeInOut" }}
                          className="overflow-hidden"
                        >
                          <form onSubmit={handleGenerateScript} className="space-y-4 mt-4">
                            <div>
                              <div className="flex items-center justify-between mb-1.5">
                                <label htmlFor="topic-input" className="block text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                                  <span className="w-2 h-2 rounded-full bg-red-500 animate-ping"></span>
                                  Video Konusu veya Detaylı Fikir (YAZMA ALANI)
                                </label>
                                <span className="text-[10px] text-indigo-400 font-extrabold bg-indigo-950/80 px-2 py-0.5 rounded border border-indigo-800/50 animate-pulse">
                                  ✍️ BURAYA YAZIN
                                </span>
                              </div>
                              <div className="relative rounded-xl p-[2px] bg-gradient-to-r from-cyan-500 via-indigo-500 to-fuchsia-500 shadow-[0_0_15px_rgba(99,102,241,0.2)]">
                                <textarea
                                  id="topic-input"
                                  value={customTopic}
                                  onChange={(e) => setCustomTopic(e.target.value)}
                                  placeholder="Aklınızdaki video konusunu buraya yazın... (Örn: Evde kendi espressonuzu barista gibi hazırlamak için 3 altın kural)"
                                  className="w-full bg-[#09090D] border-0 rounded-[10px] p-4 pr-24 text-sm text-slate-100 resize-none focus:outline-none focus:ring-1 focus:ring-indigo-400 placeholder-zinc-500 transition-all min-h-[110px]"
                                />
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const ideas = [
                                      "Kripto para yatırımı yaparken yeni başlayanların yaptığı en kritik 3 hata",
                                      "Bilgisayar başında çok vakit geçirenlere göz ve duruş sağlığı önerileri",
                                      "Günde sadece 20 sayfa kitap okuyarak hayatınızı nasıl değiştirebilirsiniz?",
                                      "Zenginlerin gizlediği 3 bütçe yönetimi kuralı",
                                      "TikTok ve Reels'da izlenmeleri uçuracak ilk 3 saniye kancaları"
                                    ];
                                    const randomIdea = ideas[Math.floor(Math.random() * ideas.length)];
                                    setCustomTopic(randomIdea);
                                  }}
                                  className="absolute bottom-3 right-3 text-[10px] bg-zinc-800 hover:bg-zinc-700 text-indigo-400 font-bold px-2.5 py-1 rounded-lg border border-zinc-700 transition-colors"
                                >
                                  Öneri Getir ✨
                                </button>
                              </div>
                            </div>

                            {/* Configurations Grid */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                              <div>
                                <label htmlFor="platform-select" className="block text-xs font-bold text-slate-500 uppercase mb-1.5">Platform Hedefi</label>
                                <select
                                  id="platform-select"
                                  value={platform}
                                  onChange={(e) => setPlatform(e.target.value)}
                                  className="w-full bg-zinc-950 border border-zinc-800 text-xs rounded-xl p-2.5 text-zinc-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                >
                                  <option value="TikTok">TikTok</option>
                                  <option value="Instagram Reels">Instagram Reels</option>
                                  <option value="YouTube Shorts">YouTube Shorts</option>
                                </select>
                              </div>

                              <div>
                                <label htmlFor="tone-select" className="block text-xs font-bold text-slate-500 uppercase mb-1.5">Ses Tonu / Tarz</label>
                                <select
                                  id="tone-select"
                                  value={tone}
                                  onChange={(e) => setTone(e.target.value)}
                                  className="w-full bg-zinc-950 border border-zinc-800 text-xs rounded-xl p-2.5 text-zinc-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                >
                                  <option value="Heyecanlı">Heyecanlı / Viral</option>
                                  <option value="Gizemli">Gizemli / Merak Uyandıran</option>
                                  <option value="Profesyonel">Eğitici / Profesyonel</option>
                                  <option value="Eğlenceli">Samimi / Eğlenceli</option>
                                  <option value="Sakin">Sakin / Lo-Fi</option>
                                </select>
                              </div>

                              <div>
                                <label htmlFor="voice-select" className="block text-xs font-bold text-slate-500 uppercase mb-1.5">Seslendirme Tipi</label>
                                <select
                                  id="voice-select"
                                  value={voiceType}
                                  onChange={(e) => setVoiceType(e.target.value)}
                                  className="w-full bg-zinc-950 border border-zinc-800 text-xs rounded-xl p-2.5 text-zinc-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                >
                                  <option value="Erkek">Yapay Zeka Erkek Sesi</option>
                                  <option value="Kadın">Yapay Zeka Kadın Sesi</option>
                                </select>
                              </div>

                              <div>
                                <label htmlFor="duration-select" className="block text-xs font-bold text-slate-500 uppercase mb-1.5">Video Hedef Süresi</label>
                                <select
                                  id="duration-select"
                                  value={duration}
                                  onChange={(e) => setDuration(Number(e.target.value))}
                                  className="w-full bg-zinc-950 border border-zinc-800 text-xs rounded-xl p-2.5 text-zinc-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                >
                                  <option value={15}>15 Saniye (Çok Kısa / Dinamik)</option>
                                  <option value={20}>20 Saniye (Standart Shorts)</option>
                                  <option value={30}>30 Saniye (Detaylı Bilgi)</option>
                                </select>
                              </div>
                            </div>

                            <button
                              type="submit"
                              disabled={isGeneratingScript || !customTopic.trim()}
                              className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-cyan-600 via-indigo-600 to-fuchsia-600 hover:opacity-90 disabled:opacity-50 text-white font-bold text-xs py-3 rounded-xl transition-all shadow-lg shadow-indigo-950/50 cursor-pointer"
                            >
                              {isGeneratingScript ? (
                                <>
                                  <RefreshCw className="w-4 h-4 animate-spin" />
                                  Yapay Zeka Sahneleri Tasarlıyor, Stok Görselleri Eşleştiriyor...
                                </>
                              ) : (
                                <>
                                  <Sparkles className="w-4 h-4 fill-white/20" />
                                  Yapay Zeka Destekli Video Senaryosu & Sahnesi Üret
                                </>
                              )}
                            </button>
                          </form>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* AI Voiceover Studio Panel */}
                  <div className="bg-gradient-to-r from-zinc-900/60 to-indigo-950/25 border border-indigo-500/20 rounded-2xl p-5 shadow-lg">
                    <div 
                      onClick={() => setIsVoiceStudioOpen(!isVoiceStudioOpen)}
                      className="flex items-center justify-between cursor-pointer select-none"
                    >
                      <div className="flex-1 pr-4 flex items-center gap-2">
                        <Volume2 className="w-4.5 h-4.5 text-cyan-400" />
                        <h2 className="text-sm font-bold text-slate-100">
                          Seslendirme Stüdyosu
                        </h2>
                        {isVoiceStudioOpen && (
                          <span className="text-[10px] uppercase font-bold tracking-wider bg-cyan-950/60 text-cyan-400 px-2.5 py-0.5 rounded border border-cyan-800/50 ml-2 shrink-0">
                            Vertex AI TTS
                          </span>
                        )}
                      </div>
                      <button 
                        type="button"
                        className="text-zinc-400 hover:text-white p-1.5 rounded-lg bg-zinc-950/40 border border-white/5 transition-colors shrink-0 cursor-pointer"
                      >
                        {isVoiceStudioOpen ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>
                    </div>

                    <AnimatePresence initial={false}>
                      {isVoiceStudioOpen && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2, ease: "easeInOut" }}
                          className="overflow-hidden"
                        >
                          <div className="space-y-4 mt-4">
                            <p className="text-xs text-slate-400 leading-relaxed">
                              Videonuzun altyazılarını farklı dillerde, tonlarda ve stüdyo kalitesinde gerçekçi yapay zeka seslendirmelerine dönüştürün.
                            </p>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                              {/* Language Selection */}
                              <div>
                                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Seslendirme Dili</label>
                                <select
                                  value={voiceLanguage}
                                  onChange={(e) => setVoiceLanguage(e.target.value)}
                                  className="w-full bg-zinc-950 border border-zinc-800/80 text-xs rounded-xl p-2.5 text-zinc-300 focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all cursor-pointer"
                                >
                                  <option value="tr-TR">Türkçe (tr-TR)</option>
                                </select>
                              </div>

                              {/* Tone Selection */}
                              <div>
                                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Konuşma Tonu</label>
                                <select
                                  value={voiceTone}
                                  onChange={(e) => setVoiceTone(e.target.value)}
                                  className="w-full bg-zinc-950 border border-zinc-800/80 text-xs rounded-xl p-2.5 text-zinc-300 focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all cursor-pointer"
                                >
                                  <option value="Neşeli">Neşeli / Heyecanlı (Cheerful)</option>
                                  <option value="Ciddi">Ciddi / Resmi (Serious)</option>
                                  <option value="Bilgilendirici">Bilgilendirici / Eğitici (Informative)</option>
                                  <option value="Eğlenceli">Eğlenceli / Samimi (Playful)</option>
                                  <option value="Gizemli">Gizemli / Merak Uyandıran (Mysterious)</option>
                                </select>
                              </div>

                              {/* AI Actor Selection */}
                              <div>
                                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Yapay Zeka Karakteri</label>
                                <select
                                  value={voiceActor}
                                  onChange={(e) => setVoiceActor(e.target.value)}
                                  className="w-full bg-zinc-950 border border-zinc-800/80 text-xs rounded-xl p-2.5 text-zinc-300 focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all cursor-pointer"
                                >
                                  <option value="Aoede">Aoede (Kadın - Sıcak ve doğal)</option>
                                  <option value="Kore">Kore (Kadın - Net ve enerjik)</option>
                                  <option value="Zephyr">Zephyr (Kadın - Profesyonel ve parlak)</option>
                                  <option value="Charon">Charon (Erkek - Güçlü)</option>
                                  <option value="Puck">Puck (Erkek - Sempatik)</option>
                                  <option value="Fenrir">Fenrir (Erkek - Derin ve ciddi)</option>
                                </select>
                              </div>
                            </div>

                            <div className="border-t border-zinc-800/60 pt-4">
                              <div className="bg-zinc-950/50 border border-zinc-800/50 rounded-xl p-3 text-[11px] text-slate-400 leading-relaxed">
                                Arka plan müziği videoya eklenmez. Videoyu TikTok'a yüklerken müziği TikTok içinden seçebilirsiniz.
                              </div>
                            </div>

                            {/* Trigger Voiceover Generation button */}
                            <button
                              type="button"
                              onClick={handleGenerateVoiceover}
                              disabled={isGeneratingVoiceover || script.scenes.length === 0}
                              className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 disabled:opacity-50 text-white font-extrabold text-xs py-3 rounded-xl transition-all shadow-md active:scale-95 cursor-pointer"
                            >
                              {isGeneratingVoiceover ? (
                                <>
                                  <RefreshCw className="w-4 h-4 animate-spin text-white" />
                                  Seçilen Tonlama ile Yapay Zeka Sesleri Sentezleniyor...
                                </>
                              ) : (
                                <>
                                  <Wand2 className="w-4 h-4 text-white" />
                                  Tüm Sahneler için Stüdyo Kalitesinde Seslendirme Üret ({voiceLanguage} - {voiceTone})
                                </>
                              )}
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Active Scene Sequencer & Customizer */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                          <Film className="w-4 h-4 text-indigo-400" />
                          Senaryo Sahne Sıralayıcı (Düzenleme Paneli)
                        </h3>
                        <p className="text-[11px] text-slate-500">Sahnelerin üzerine tıklayarak altyazıyı, sesi ve görsel arama anahtar kelimelerini manuel güncelleyebilirsiniz.</p>
                      </div>

                      <button
                        id="add-scene-manual"
                        onClick={handleAddScene}
                        className="flex items-center gap-1 bg-zinc-800 hover:bg-zinc-700 text-indigo-400 hover:text-indigo-300 text-xs px-3 py-1.5 rounded-lg border border-zinc-700/80 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Sahne Ekle
                      </button>
                    </div>

                    {/* Scene List Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {script.scenes.map((scene, idx) => (
                        <div
                          key={idx}
                          onClick={() => setCurrentSceneIndex(idx)}
                          className={`relative p-4 rounded-xl border transition-all duration-300 cursor-pointer ${
                            currentSceneIndex === idx 
                              ? "bg-zinc-900 border-indigo-500/80 shadow-md shadow-indigo-950/20" 
                              : "bg-zinc-950 border-white/5 hover:border-zinc-800"
                          }`}
                        >
                          {/* Top actions */}
                          <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] font-extrabold bg-zinc-800 text-zinc-300 px-2 py-0.5 rounded-full">
                                SAHNE {scene.sceneNumber} ({scene.duration}sn)
                              </span>
                              <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${scene.videoUrl ? 'bg-indigo-950/60 text-indigo-400 border border-indigo-800/40' : 'bg-cyan-950/60 text-cyan-400 border border-cyan-800/40'}`}>
                                {scene.videoUrl ? '🎥 Video' : '📷 Görsel'}
                              </span>
                            </div>
                            
                            <div className="flex items-center gap-1.5">
                              <select
                                id={`scene-transition-${idx}`}
                                value={scene.transition}
                                onChange={(e) => handleSceneFieldChange(idx, "transition", e.target.value)}
                                className="bg-zinc-900 border border-zinc-800 text-[10px] text-zinc-400 rounded px-1.5 py-0.5 outline-none focus:border-indigo-500"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <option value="fade">Fade Geçişi</option>
                                <option value="zoom-in">Zoom In</option>
                                <option value="zoom-out">Zoom Out</option>
                                <option value="slide-left">Sola Kayma</option>
                                <option value="slide-right">Sağa Kayma</option>
                                <option value="pan-left">Pan Sol</option>
                                <option value="pan-right">Pan Sağ</option>
                                <option value="tilt-in">Tilt Giriş</option>
                                <option value="pulse">Pulse Yakınlaşma</option>
                                <option value="blur-in">Blur Açılış</option>
                                <option value="flash-cut">Flash Cut</option>
                                <option value="none">Animasyon Yok</option>
                              </select>

                              <button
                                id={`delete-scene-${idx}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteScene(idx);
                                }}
                                className="text-zinc-500 hover:text-red-400 p-1"
                                title="Sahneyi Sil"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Editable form inside card */}
                          <div className="space-y-3" onClick={(e) => e.stopPropagation()}>
                            <div>
                              <label className="block text-[10px] text-zinc-500 uppercase font-bold mb-1">Ekranda Görünecek Altyazı</label>
                              <input
                                type="text"
                                value={scene.subtitle}
                                onChange={(e) => handleSceneFieldChange(idx, "subtitle", e.target.value)}
                                className="w-full bg-zinc-950 border border-zinc-800 text-xs rounded p-2 text-zinc-200 focus:outline-none focus:border-indigo-500"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] text-zinc-500 uppercase font-bold mb-1">Altyazı Preseti</label>
                              <select
                                value={scene.captionPresetId || (idx === 0 ? "hook-bold" : "story-clean")}
                                onChange={(e) => handleSceneCaptionPresetChange(idx, e.target.value as CaptionPresetId)}
                                className="w-full bg-zinc-950 border border-zinc-800 text-[11px] rounded p-2 text-zinc-300 focus:outline-none focus:border-indigo-500"
                              >
                                {CAPTION_PRESETS.map((preset) => (
                                  <option key={preset.id} value={preset.id}>
                                    {preset.label} - {preset.helper}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className="block text-[10px] text-zinc-500 uppercase font-bold mb-1">Altyazı Stili</label>
                                <select
                                  value={scene.subtitleStyle || "tiktok"}
                                  onChange={(e) => handleSceneFieldChange(idx, "subtitleStyle", e.target.value)}
                                  className="w-full bg-zinc-950 border border-zinc-800 text-[11px] rounded p-2 text-zinc-300 focus:outline-none focus:border-indigo-500"
                                >
                                  <option value="tiktok">TikTok Bold</option>
                                  <option value="classic">Klasik</option>
                                  <option value="neon">Neon</option>
                                  <option value="box">Kutu</option>
                                  <option value="minimal">Minimal</option>
                                </select>
                              </div>

                              <div>
                                <label className="block text-[10px] text-zinc-500 uppercase font-bold mb-1">Yazı Tipi (Font)</label>
                                <select
                                  value={scene.subtitleFont || "Inter"}
                                  onChange={(e) => handleSceneFieldChange(idx, "subtitleFont", e.target.value)}
                                  className="w-full bg-zinc-950 border border-zinc-800 text-[11px] rounded p-2 text-zinc-300 focus:outline-none focus:border-indigo-500"
                                >
                                  <optgroup label="Standart">
                                    <option value="Inter">Inter</option>
                                    <option value="Impact">Impact</option>
                                  </optgroup>
                                  <optgroup label="Viral &amp; Dramatik">
                                    <option value="Archivo Black">Archivo Black</option>
                                    <option value="Anton">Anton</option>
                                    <option value="Bebas Neue">Bebas Neue</option>
                                    <option value="League Spartan">League Spartan</option>
                                    <option value="Oswald">Oswald</option>
                                    <option value="Kanit">Kanit</option>
                                    <option value="Russo One">Russo One</option>
                                    <option value="Bangers">Bangers</option>
                                    <option value="Luckiest Guy">Luckiest Guy</option>
                                    <option value="Alfa Slab One">Alfa Slab One</option>
                                  </optgroup>
                                  <optgroup label="Modern &amp; Şık">
                                    <option value="Montserrat">Montserrat</option>
                                    <option value="Poppins">Poppins</option>
                                    <option value="DM Sans">DM Sans</option>
                                    <option value="Righteous">Righteous</option>
                                    <option value="Barlow Condensed">Barlow Condensed</option>
                                    <option value="Teko">Teko</option>
                                    <option value="Exo 2">Exo 2</option>
                                    <option value="Black Han Sans">Black Han Sans</option>
                                  </optgroup>
                                  <optgroup label="Eğlenceli &amp; Farklı">
                                    <option value="Lilita One">Lilita One</option>
                                    <option value="Baloo 2">Baloo 2</option>
                                    <option value="Fredoka">Fredoka</option>
                                    <option value="Press Start 2P">Press Start 2P (Pixel)</option>
                                  </optgroup>
                                </select>
                              </div>

                              <div>
                                <label className="block text-[10px] text-zinc-500 uppercase font-bold mb-1">Altyazı Rengi</label>
                                <div className="flex gap-1.5 items-center">
                                  <select
                                    value={scene.subtitleColor || "#facc15"}
                                    onChange={(e) => handleSceneFieldChange(idx, "subtitleColor", e.target.value)}
                                    className="flex-1 bg-zinc-950 border border-zinc-800 text-[11px] rounded p-2 text-zinc-300 focus:outline-none focus:border-indigo-500"
                                  >
                                    <option value="#facc15">Sarı</option>
                                    <option value="#ffffff">Beyaz</option>
                                    <option value="#67e8f9">Cyan</option>
                                    <option value="#fb7185">Pembe</option>
                                    <option value="#86efac">Yeşil</option>
                                    <option value="#c4b5fd">Mor</option>
                                    <option value="#ef4444">Kırmızı</option>
                                    <option value="#f97316">Turuncu</option>
                                    <option value="#3b82f6">Mavi</option>
                                    <option value="#eab308">Altın</option>
                                    {!["#facc15", "#ffffff", "#67e8f9", "#fb7185", "#86efac", "#c4b5fd", "#ef4444", "#f97316", "#3b82f6", "#eab308"].includes(scene.subtitleColor || "") && (
                                      <option value={scene.subtitleColor}>Özel ({scene.subtitleColor})</option>
                                    )}
                                  </select>
                                  <input 
                                    type="color"
                                    value={scene.subtitleColor || "#facc15"}
                                    onChange={(e) => handleSceneFieldChange(idx, "subtitleColor", e.target.value)}
                                    className="w-8 h-8 rounded border border-zinc-800 bg-transparent cursor-pointer p-0.5 shrink-0"
                                    title="Özel Renk Seç"
                                  />
                                </div>
                              </div>

                              <div>
                                <label className="block text-[10px] text-zinc-500 uppercase font-bold mb-1">Altyazı Animasyonu</label>
                                <select
                                  value={scene.subtitleAnimation || "pop"}
                                  onChange={(e) => handleSceneFieldChange(idx, "subtitleAnimation", e.target.value)}
                                  className="w-full bg-zinc-950 border border-zinc-800 text-[11px] rounded p-2 text-zinc-300 focus:outline-none focus:border-indigo-500"
                                >
                                  <option value="pop">Pop</option>
                                  <option value="capcut-zoom">CapCut Zoom</option>
                                  <option value="canva-rise">Canva Rise</option>
                                  <option value="kinetic">Kinetic</option>
                                  <option value="wipe">Wipe</option>
                                  <option value="glitch">Glitch</option>
                                  <option value="stomp">Stomp</option>
                                  <option value="slide-up">Yukarı Kay</option>
                                  <option value="typewriter">Typewriter</option>
                                  <option value="bounce">Bounce</option>
                                  <option value="fade">Fade</option>
                                  <option value="none">Yok</option>
                                </select>
                              </div>
                            </div>

                            <div>
                              <label className="block text-[10px] text-zinc-500 uppercase font-bold mb-1">Yapay Zeka Seslendirme Okuma Metni</label>
                              <textarea
                                value={scene.narration}
                                onChange={(e) => handleSceneFieldChange(idx, "narration", e.target.value)}
                                rows={2}
                                className="w-full bg-zinc-950 border border-zinc-800 text-xs rounded p-2 text-zinc-200 focus:outline-none focus:border-indigo-500 resize-none"
                              />
                              <label className="mt-1.5 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded border border-emerald-800/40 bg-emerald-950/30 py-2 text-[10px] font-bold text-emerald-300 transition-colors hover:bg-emerald-950/50">
                                <Volume2 className="h-3.5 w-3.5" />
                                Dışarıdan Ses Ekle
                                <input
                                  type="file"
                                  accept="audio/*"
                                  onChange={(e) => handleUploadSceneAudio(idx, e)}
                                  className="sr-only"
                                />
                              </label>
                              {scene.audioBase64 && (
                                <p className="mt-1 text-[9px] text-emerald-300/70 leading-relaxed">
                                  Aktif ses: {scene.audioSource === "upload" ? (scene.audioName || "Yüklenen ses") : "AI seslendirme"}
                                </p>
                              )}
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[10px] text-zinc-500 uppercase font-bold mb-1">Stok Arama Kelimesi (İngilizce)</label>
                                <input
                                  type="text"
                                  value={scene.searchQuery}
                                  onChange={(e) => handleSceneFieldChange(idx, "searchQuery", e.target.value)}
                                  className="w-full bg-zinc-950 border border-zinc-800 text-xs rounded p-2 text-zinc-300 focus:outline-none focus:border-indigo-500"
                                />
                                
                                <div className="mt-2.5 flex gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleSceneFieldChange(idx, "mediaType", "image")}
                                    className={`flex-1 text-[10px] py-1.5 rounded font-bold border transition-colors cursor-pointer ${
                                      (scene.mediaType === "image" || (!scene.mediaType && !scene.videoUrl))
                                        ? "bg-cyan-950/60 border-cyan-800/80 text-cyan-400"
                                        : "bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-700"
                                    }`}
                                  >
                                    📷 Görsel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSceneFieldChange(idx, "mediaType", "video")}
                                    disabled={!scene.videoUrl}
                                    className={`flex-1 text-[10px] py-1.5 rounded font-bold border transition-colors cursor-pointer ${
                                      (scene.mediaType === "video" || (!scene.mediaType && scene.videoUrl))
                                        ? "bg-indigo-950/60 border-indigo-800/80 text-indigo-400"
                                        : "bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-700 disabled:opacity-30 disabled:hover:border-zinc-800"
                                    }`}
                                    title={!scene.videoUrl ? "Önce video eklemelisiniz" : "Video kullan"}
                                  >
                                    🎥 Video
                                  </button>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => handleRefreshSceneImage(idx)}
                                  disabled={refreshingSceneIndex === idx}
                                  className="mt-2 w-full bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 border border-zinc-800 text-[10px] text-cyan-300 font-bold py-2 rounded transition-colors cursor-pointer"
                                >
                                  {refreshingSceneIndex === idx ? "Görsel Aranıyor..." : "📷 Görseli Yenile"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleGenerateSceneImage(idx)}
                                  disabled={generatingSceneImageIndex === idx}
                                  className="mt-1.5 w-full bg-fuchsia-950/40 hover:bg-fuchsia-950/60 disabled:opacity-50 border border-fuchsia-800/40 text-[10px] text-fuchsia-300 font-bold py-2 rounded transition-colors cursor-pointer"
                                >
                                  {generatingSceneImageIndex === idx ? "AI Görsel Üretiliyor..." : "AI ile Basit Görsel Üret"}
                                </button>
                                <label className="mt-1.5 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded border border-cyan-800/40 bg-cyan-950/30 py-2 text-[10px] font-bold text-cyan-300 transition-colors hover:bg-cyan-950/50">
                                  📁 Dışarıdan Resim Ekle
                                  <input
                                    type="file"
                                    accept="image/*"
                                    onChange={(e) => handleUploadSceneImage(idx, e)}
                                    className="sr-only"
                                  />
                                </label>
                                <label className="mt-1.5 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded border border-indigo-800/40 bg-indigo-950/30 py-2 text-[10px] font-bold text-indigo-300 transition-colors hover:bg-indigo-950/50">
                                  🎥 Dışarıdan Video/Klip Ekle
                                  <input
                                    type="file"
                                    accept="video/*"
                                    onChange={(e) => handleUploadSceneVideo(idx, e)}
                                    className="sr-only"
                                  />
                                </label>
                                {scene.videoUrl && (
                                  <p className="mt-1 text-[9px] text-indigo-300/70 leading-relaxed truncate">
                                    Aktif klip: {scene.videoAuthor || "Yüklenen video"}
                                  </p>
                                )}
                                {(scene.mediaType === "image" || (!scene.mediaType && !scene.videoUrl)) && (
                                  <div className="mt-2 rounded border border-zinc-800 bg-zinc-950/70 p-2.5 space-y-2">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-[10px] font-bold uppercase text-zinc-500">Görsel İnce Ayar</span>
                                      <button
                                        type="button"
                                        onClick={() => handleResetSceneImageFraming(idx)}
                                        className="text-[9px] font-bold text-zinc-500 hover:text-cyan-300 transition-colors"
                                      >
                                        Sıfırla
                                      </button>
                                    </div>
                                    <label className="block">
                                      <span className="mb-1 flex justify-between text-[9px] text-zinc-500">
                                        <span>Boyut</span>
                                        <span>{Math.round((scene.imageScale || 1) * 100)}%</span>
                                      </span>
                                      <input
                                        type="range"
                                        min={50}
                                        max={200}
                                        step={5}
                                        value={Math.round((scene.imageScale || 1) * 100)}
                                        onChange={(e) => handleSceneFieldChange(idx, "imageScale", Number(e.target.value) / 100)}
                                        className="w-full accent-cyan-500"
                                      />
                                    </label>
                                    <label className="block">
                                      <span className="mb-1 flex justify-between text-[9px] text-zinc-500">
                                        <span>Sağ / Sol</span>
                                        <span>{scene.imagePositionX || 0}</span>
                                      </span>
                                      <input
                                        type="range"
                                        min={-100}
                                        max={100}
                                        step={5}
                                        value={scene.imagePositionX || 0}
                                        onChange={(e) => handleSceneFieldChange(idx, "imagePositionX", Number(e.target.value))}
                                        className="w-full accent-cyan-500"
                                      />
                                    </label>
                                    <label className="block">
                                      <span className="mb-1 flex justify-between text-[9px] text-zinc-500">
                                        <span>Yukarı / Aşağı</span>
                                        <span>{scene.imagePositionY || 0}</span>
                                      </span>
                                      <input
                                        type="range"
                                        min={-100}
                                        max={100}
                                        step={5}
                                        value={scene.imagePositionY || 0}
                                        onChange={(e) => handleSceneFieldChange(idx, "imagePositionY", Number(e.target.value))}
                                        className="w-full accent-cyan-500"
                                      />
                                    </label>
                                  </div>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleRefreshSceneVideo(idx)}
                                  disabled={refreshingSceneVideoIndex === idx}
                                  className="mt-1.5 w-full bg-indigo-950/40 hover:bg-indigo-950/60 disabled:opacity-50 border border-indigo-800/40 text-[10px] text-indigo-300 font-bold py-2 rounded transition-colors cursor-pointer"
                                >
                                  {refreshingSceneVideoIndex === idx ? "Video Aranıyor..." : "🎥 Videoyu Yenile/Ekle"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleGenerateSceneVideo(idx)}
                                  disabled={generatingSceneVideoIndex === idx}
                                  className="mt-1.5 w-full bg-violet-950/40 hover:bg-violet-950/60 disabled:opacity-50 border border-violet-800/40 text-[10px] text-violet-300 font-bold py-2 rounded transition-colors cursor-pointer"
                                  title="AI video üretimi pahalı ve yavaş olabilir; video sessiz üretilir."
                                >
                                  {generatingSceneVideoIndex === idx ? "AI Video Üretiliyor..." : "✨ AI 4 sn Video Üret"}
                                </button>
                                <p className="text-[9px] text-violet-300/60 mt-1 leading-relaxed">
                                  AI video sessiz üretilir; seslendirme ve altyazı export sırasında eklenir.
                                </p>
                                {scene.videoSource && (
                                  <p className="text-[9px] text-indigo-400/70 mt-1 leading-relaxed">
                                    {scene.videoSource}: {scene.videoAuthor || "Stok video"}
                                  </p>
                                )}
                                {scene.imageSource && !scene.videoSource && (
                                  <p className="text-[9px] text-zinc-500 mt-1 leading-relaxed">
                                    {scene.imageSource}: {scene.imageAuthor || "Stok görsel"}
                                  </p>
                                )}
                              </div>
                              
                              <div>
                                <label className="block text-[10px] text-zinc-500 uppercase font-bold mb-1">Süre (Saniye)</label>
                                <input
                                  type="number"
                                  min={1}
                                  max={10}
                                  value={scene.duration}
                                  onChange={(e) => handleSceneFieldChange(idx, "duration", Math.max(1, Number(e.target.value)))}
                                  className="w-full bg-zinc-950 border border-zinc-800 text-xs rounded p-2 text-zinc-300 focus:outline-none focus:border-indigo-500"
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Template Meta Compiler Area */}
                  <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-5 space-y-4">
                    <h3 className="text-sm font-bold text-zinc-200 flex items-center gap-2">
                      <Share2 className="w-4 h-4 text-indigo-400" />
                      Algoritma Dostu Paylaşım Şablonu
                    </h3>
                    
                    <div className="space-y-3">
                      <div>
                        <label htmlFor="script-title-input" className="block text-[10px] text-zinc-400 uppercase font-bold mb-1">Video Başlığı</label>
                        <input
                          id="script-title-input"
                          type="text"
                          value={script.title}
                          onChange={(e) => setScript({ ...script, title: e.target.value })}
                          className="w-full bg-zinc-950 border border-zinc-800 text-xs rounded-xl p-2.5 text-zinc-200 focus:outline-none focus:border-indigo-500"
                        />
                      </div>

                      <div>
                        <label htmlFor="script-desc-input" className="block text-[10px] text-zinc-400 uppercase font-bold mb-1">Metin Açıklaması & Hashtagler</label>
                        <textarea
                          id="script-desc-input"
                          value={script.description}
                          onChange={(e) => setScript({ ...script, description: e.target.value })}
                          rows={3}
                          className="w-full bg-zinc-950 border border-zinc-800 text-xs rounded-xl p-2.5 text-zinc-200 focus:outline-none focus:border-indigo-500 resize-none"
                        />
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* TAB 2: Trending Topics */}
              {activeTab === "trends" && (
                <motion.div
                  key="trends-tab"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-4"
                >
                  {/* Custom Topic Quick Redirect Banner */}
                  <div className="bg-gradient-to-r from-indigo-950/40 via-purple-950/25 to-zinc-900/50 border border-indigo-500/30 p-4 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-indigo-600/20 flex items-center justify-center border border-indigo-500/30 text-indigo-400">
                        <Sparkles className="w-5 h-5 animate-pulse" />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-slate-200">Kendi Konunuzla Özgün Video mu Üretmek İstiyorsunuz?</h4>
                        <p className="text-[11px] text-slate-400 mt-0.5">Viral trendlerin dışına çıkıp dilediğiniz özel bir fikirle dikey video senaryosu ve görselleri tasarlayın.</p>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setActiveTab("create");
                        setTimeout(() => {
                          const el = document.getElementById("topic-input");
                          if (el) {
                            el.focus();
                            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          }
                        }, 150);
                      }}
                      className="bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs px-4 py-2.5 rounded-xl border border-indigo-400/30 transition-all active:scale-95 cursor-pointer whitespace-nowrap shadow-lg shadow-indigo-950/50"
                    >
                      Özel Konu Yaz ✍️
                    </button>
                  </div>

                  <TrendList onSelectTrend={handleSelectTrend} />
                </motion.div>
              )}

              {/* TAB 3: Algoritma Analiz Aracı */}
              {activeTab === "analytics" && (
                <motion.div
                  key="analytics-tab"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-6 lg:overflow-y-auto flex-1 pr-1"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-zinc-900/60 border border-zinc-800 p-4 rounded-xl">
                    <div>
                      <h2 className="text-base font-bold text-zinc-100 flex items-center gap-2">
                        <BarChart3 className="w-5 h-5 text-fuchsia-400" />
                        Viral Algoritma & Performans Analizi
                      </h2>
                      <p className="text-xs text-zinc-400">
                        Videonuzun başlığını, açıklamasını ve kancasını analiz ederek yayınlanmadan önce virallik skoru ölçün.
                      </p>
                    </div>

                    <button
                      id="run-analysis-btn"
                      onClick={() => handleRunAnalysis()}
                      disabled={isAnalyzing}
                      className="px-4 py-2 bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-bold text-xs rounded-lg flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      {isAnalyzing ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          Hesaplanıyor...
                        </>
                      ) : (
                        <>
                          <TrendingUp className="w-3.5 h-3.5" />
                          Analiz Et & Puanla
                        </>
                      )}
                    </button>
                  </div>

                  {/* Stats Cards Row */}
                  {analysisResult && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {/* Score card */}
                      <div className="bg-cyan-500/10 border border-cyan-500/20 p-4 rounded-xl flex flex-col justify-between h-28 relative overflow-hidden">
                        <p className="text-[10px] text-cyan-400 uppercase font-bold tracking-wider">Virallik Potansiyel Skoru</p>
                        <div className="flex items-end justify-between z-10">
                          <span className="text-4xl font-extrabold text-white tracking-tight">{analysisResult.score}%</span>
                          <span className="text-[10px] text-cyan-400 mb-1 leading-none uppercase font-bold bg-cyan-950/60 px-2 py-1 rounded border border-cyan-800/40">
                            Trend Uyumlu
                          </span>
                        </div>
                        <div className="absolute right-[-10px] bottom-[-15px] opacity-10">
                          <BarChart3 className="w-24 h-24 text-cyan-400" />
                        </div>
                      </div>

                      {/* Potential Card */}
                      <div className="bg-fuchsia-500/10 border border-fuchsia-500/20 p-4 rounded-xl flex flex-col justify-between h-28 relative overflow-hidden">
                        <p className="text-[10px] text-fuchsia-400 uppercase font-bold tracking-wider">Algoritma Sınıfı</p>
                        <div className="flex items-end justify-between z-10">
                          <span className="text-3xl font-extrabold text-white tracking-tight">{analysisResult.viralPotential}</span>
                          <span className="text-[10px] text-fuchsia-400 mb-1 leading-none uppercase font-bold bg-fuchsia-950/60 px-2 py-1 rounded border border-fuchsia-800/40">
                            Yüksek İvme
                          </span>
                        </div>
                        <div className="absolute right-[-10px] bottom-[-15px] opacity-10">
                          <Flame className="w-24 h-24 text-fuchsia-400" />
                        </div>
                      </div>

                      {/* Best Hour Card */}
                      <div className="bg-emerald-500/10 border border-emerald-500/20 p-4 rounded-xl flex flex-col justify-between h-28 relative overflow-hidden">
                        <p className="text-[10px] text-emerald-400 uppercase font-bold tracking-wider">En İyi Paylaşım Saatleri</p>
                        <div className="flex items-end justify-between z-10">
                          <span className="text-2xl font-extrabold text-white tracking-tight">{analysisResult.optimalPostTime}</span>
                          <span className="text-[10px] text-emerald-400 mb-1 leading-none uppercase font-bold bg-emerald-950/60 px-2 py-1 rounded border border-emerald-800/40">
                            Bugün (TR)
                          </span>
                        </div>
                        <div className="absolute right-[-10px] bottom-[-15px] opacity-10">
                          <Clock className="w-24 h-24 text-emerald-400" />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Detailed Analysis Output */}
                  {analysisResult && (
                    <div className="space-y-6">
                      
                      {/* Expert Feedback */}
                      <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-5 space-y-3">
                        <h4 className="text-xs font-bold text-slate-300 uppercase tracking-widest">Algoritma Uzmanı İncelemesi</h4>
                        <p className="text-xs text-slate-300 leading-relaxed bg-zinc-950/50 p-3 rounded-xl border border-zinc-900">
                          {analysisResult.feedbackText}
                        </p>
                      </div>

                      {/* Retention tips */}
                      <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-5 space-y-3">
                        <h4 className="text-xs font-bold text-amber-400 uppercase tracking-widest flex items-center gap-1.5">
                          <Lightbulb className="w-4 h-4 fill-amber-400/20" />
                          Kanca & İzlenme Oranı (Retention) İyileştirmesi
                        </h4>
                        <p className="text-xs text-zinc-300 leading-relaxed">
                          {analysisResult.retentionTip}
                        </p>
                      </div>

                      {/* Title recommendations */}
                      <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-5 space-y-3">
                        <h4 className="text-xs font-bold text-slate-300 uppercase tracking-widest">Alternatif Yüksek Tıklamalı Viral Başlıklar</h4>
                        <div className="space-y-2">
                          {analysisResult.improvedTitle.map((title, i) => (
                            <div key={i} className="flex items-center gap-3 bg-zinc-950/50 p-3 rounded-xl border border-zinc-800/40 hover:border-indigo-500/40 transition-colors">
                              <span className="w-5 h-5 rounded-full bg-indigo-900/50 text-indigo-400 text-xs font-bold flex items-center justify-center shrink-0">
                                {i + 1}
                              </span>
                              <span className="text-xs text-slate-200 font-semibold">{title}</span>
                              <button
                                id={`apply-title-btn-${i}`}
                                onClick={() => {
                                  setScript({ ...script, title });
                                  alert(`"${title}" başlığı başarıyla uygulandı!`);
                                }}
                                className="ml-auto text-[10px] text-cyan-400 hover:underline"
                              >
                                Uygula
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Hashtags */}
                      <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-5 space-y-3">
                        <h4 className="text-xs font-bold text-slate-300 uppercase tracking-widest">Önerilen Viral Hashtag Kombinasyonu</h4>
                        <div className="flex flex-wrap gap-2">
                          {analysisResult.recommendedHashtags.map((tag, i) => (
                            <span 
                              key={i} 
                              onClick={() => {
                                if (!script.description.includes(tag)) {
                                  setScript({
                                    ...script,
                                    description: script.description + " " + tag
                                  });
                                }
                              }}
                              className="text-xs bg-zinc-950 hover:bg-indigo-950 border border-zinc-800 hover:border-indigo-800/50 text-zinc-300 px-3 py-1.5 rounded-xl transition-all cursor-pointer flex items-center gap-1"
                              title="Açıklamaya Ekle"
                            >
                              <Hash className="w-3 h-3 text-indigo-400" />
                              {tag}
                            </span>
                          ))}
                        </div>
                        <p className="text-[10px] text-zinc-500">Hashtag'lerin üzerine tıklayarak video açıklamanıza anında ekleyebilirsiniz.</p>
                      </div>

                    </div>
                  )}

                  {/* Input metrics for account history context */}
                  <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-5 space-y-4">
                    <h3 className="text-xs font-bold text-slate-300 uppercase tracking-widest">Hesap Geçmiş Verileri (Opsiyonel)</h3>
                    <p className="text-[11px] text-zinc-500">Hesap geçmişinizi buraya ekleyerek analizlerin hesabınızın mevcut kitlesine göre kişiselleştirilmesini sağlayabilirsiniz.</p>
                    
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="past-views-input" className="block text-[10px] text-zinc-400 uppercase font-bold mb-1.5">Ortalama İzlenme Sayısı</label>
                        <input
                          id="past-views-input"
                          type="text"
                          placeholder="Örn: 5000"
                          value={pastViews}
                          onChange={(e) => setPastViews(e.target.value)}
                          className="w-full bg-zinc-950 border border-zinc-800 text-xs rounded-xl p-2.5 text-zinc-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        />
                      </div>

                      <div>
                        <label htmlFor="past-comments-input" className="block text-[10px] text-zinc-400 uppercase font-bold mb-1.5">Ortalama Yorum Sayısı</label>
                        <input
                          id="past-comments-input"
                          type="text"
                          placeholder="Örn: 120"
                          value={pastComments}
                          onChange={(e) => setPastComments(e.target.value)}
                          className="w-full bg-zinc-950 border border-zinc-800 text-xs rounded-xl p-2.5 text-zinc-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        />
                      </div>
                    </div>
                  </div>

                </motion.div>
              )}

              {/* TAB 4: My Content library */}
              {activeTab === "my-content" && (
                <motion.div
                  key="my-content-tab"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-4 lg:overflow-y-auto flex-1 pr-1"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
                        <FolderHeart className="w-5 h-5 text-emerald-400" />
                        Senaryo Kütüphanem
                      </h2>
                      <p className="text-xs text-slate-400">Daha önce ürettiğiniz ve kaydettiğiniz tüm video tasarımları</p>
                    </div>
                  </div>

                  {savedScripts.length === 0 ? (
                    <div className="text-center py-16 bg-zinc-900/20 border border-dashed border-zinc-800 rounded-2xl">
                      <FolderHeart className="w-12 h-12 text-zinc-700 mx-auto mb-3" />
                      <p className="text-zinc-400 text-sm">Henüz kütüphanenize kaydedilmiş bir senaryo bulunmuyor.</p>
                      <button
                        onClick={() => setActiveTab("create")}
                        className="mt-4 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold py-2 px-4 rounded-xl transition-colors cursor-pointer"
                      >
                        Hemen İlk Videonu Üret
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {savedScripts.map((item, index) => (
                        <div
                          key={index}
                          className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-4 flex flex-col justify-between hover:border-emerald-500/30 transition-all duration-300"
                        >
                          <div className="space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-bold bg-emerald-950/50 text-emerald-400 px-2.5 py-0.5 rounded-full border border-emerald-900/30">
                                {item.scenes.length} Sahne • {item.soundMood}
                              </span>
                              
                              <button
                                id={`delete-saved-btn-${index}`}
                                onClick={() => {
                                  if (confirm(`"${item.title}" senaryosunu silmek istediğinizden emin misiniz?`)) {
                                    deleteScriptFromStorage(item.title);
                                  }
                                }}
                                className="text-zinc-500 hover:text-red-400 p-1"
                                title="Kütüphaneden Kaldır"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>

                            <h3 className="text-sm font-bold text-zinc-100">{item.title}</h3>
                            <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed">{item.description}</p>
                          </div>

                          <div className="mt-5 pt-3 border-t border-zinc-800/50 flex gap-2">
                            <button
                              id={`load-saved-btn-${index}`}
                              onClick={() => {
                                setScript(item);
                                setCurrentSceneIndex(0);
                                setActiveTab("create");
                                setScriptSuccessMessage("Taslak başarıyla çalışma alanına yüklendi!");
                                setTimeout(() => setScriptSuccessMessage(null), 3000);
                              }}
                              className="flex-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold py-2 px-3 rounded-xl border border-zinc-700/80 transition-colors cursor-pointer text-center"
                            >
                              Düzenleyiciye Yükle
                            </button>
                            
                            <button
                              id={`analyze-saved-btn-${index}`}
                              onClick={() => {
                                setScript(item);
                                setCurrentSceneIndex(0);
                                setActiveTab("analytics");
                                handleRunAnalysis(item);
                              }}
                              className="bg-indigo-950 hover:bg-indigo-900 text-indigo-400 text-xs font-bold px-3 py-2 rounded-xl border border-indigo-900/40 transition-colors cursor-pointer"
                              title="Hemen Analiz Et"
                            >
                              <BarChart3 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </motion.div>
              )}

            </AnimatePresence>

          </section>

        </main>
      </div>

      <ExportModal
        script={script}
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
      />
    </div>
  );
}


