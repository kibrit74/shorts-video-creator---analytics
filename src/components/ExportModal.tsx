import React, { useState, useEffect, useRef } from "react";
import { VideoScript } from "../types";
import { 
  X, 
  Settings2, 
  Video, 
  Loader2, 
  Download, 
  Sparkles, 
  AlertCircle, 
  CheckCircle2, 
  HelpCircle
} from "lucide-react";

interface ExportModalProps {
  script: VideoScript;
  isOpen: boolean;
  onClose: () => void;
}

// Map of common keywords to high-quality curated stock image IDs on Unsplash
const STOCK_IMAGES: { [key: string]: string } = {
  coffee: "1511920170033-f8396924c348",
  coding: "1555066931-4365d14bab8c",
  developer: "1607799279861-4dd421887fb3",
  tech: "1518770660439-4636190af475",
  motivation: "1506126613408-eca07ce68773",
  gym: "1517838277536-f5f99be501cd",
  fitness: "1517838277536-f5f99be501cd",
  travel: "1469854523086-cc02fe5d8800",
  nature: "1447752875215-b2761acb3c5d",
  finance: "1559526324-4b87b5e36e44",
  money: "1564982752-a922271297e2",
  business: "1486406146926-c627a92ad1ab",
  cyberpunk: "1515621061946-eff1c2a352bd",
  space: "1451187580459-43490279c0fa",
  ai: "1677442136019-21780efad99a",
  artificial: "1677442136019-21780efad99a",
  future: "1451187580459-43490279c0fa",
  default: "1501854140801-50d01698950b"
};

const getStockImageUrl = (query: string) => {
  const cleanQuery = query.toLowerCase().trim();
  let imageId = STOCK_IMAGES.default;

  for (const key of Object.keys(STOCK_IMAGES)) {
    if (cleanQuery.includes(key)) {
      imageId = STOCK_IMAGES[key];
      break;
    }
  }

  if (imageId === STOCK_IMAGES.default && cleanQuery.length > 0) {
    const seed = cleanQuery.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0);
    return `https://images.unsplash.com/photo-1506126613408-eca07ce68773?auto=format&fit=crop&q=80&w=720&sig=${seed}`;
  }

  return `https://images.unsplash.com/photo-${imageId}?auto=format&fit=crop&q=80&w=720`;
};

export default function ExportModal({
  script,
  isOpen,
  onClose
}: ExportModalProps) {
  const [exportState, setExportState] = useState<"idle" | "loading" | "rendering" | "ready" | "error">("idle");
  const [progress, setProgress] = useState<number>(0);
  const [statusText, setStatusText] = useState<string>("");
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>("");

  // Export Settings
  const [subtitleStyle, setSubtitleStyle] = useState<"tiktok" | "classic" | "neon" | "box" | "minimal">("tiktok");
  const [subtitleFont, setSubtitleFont] = useState<string>("Inter");
  const [resolution, setResolution] = useState<"720p" | "1080p">("720p");
  const [includeWatermark, setIncludeWatermark] = useState<boolean>(false);
  const [fps, setFps] = useState<30 | 60>(30);

  const eventSourceRef = useRef<EventSource | null>(null);

  // Cleanup on unmount or close
  useEffect(() => {
    return () => {
      cleanupResources();
    };
  }, [isOpen]);

  const cleanupResources = () => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
  };

  const handleClose = () => {
    cleanupResources();
    onClose();
  };

  const startExport = async () => {
    if (script.scenes.length === 0) return;

    setExportState("loading");
    setProgress(5);
    setStatusText("Kurgu talebi sunucuya iletiliyor...");
    setVideoUrl(null);
    setErrorMessage("");

    try {
      // 1. Submit render request to the server
      const response = await fetch("/api/render-video", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: script.title,
          scenes: script.scenes.map(scene => ({
            ...scene,
            imageUrl: scene.imageUrl || getStockImageUrl(scene.searchQuery),
            mediaType: scene.mediaType
          })),
          resolution,
          subtitleStyle,
          subtitleFont,
          includeWatermark,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.details || errorData.error || "Sunucu kurgu talebini kabul etmedi.");
      }

      const { jobId } = await response.json();
      setStatusText("Kuyruğa alındı, işleme bekleniyor...");

      // 2. Establish SSE EventSource to listen for progress updates
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }

      const eventSource = new EventSource(`/api/render-status/${jobId}`);
      eventSourceRef.current = eventSource;

      eventSource.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);

          if (data.status === "processing") {
            setExportState("rendering");
          }

          if (data.stage) {
            setStatusText(data.stage);
          }
          if (typeof data.percent === "number") {
            setProgress(data.percent);
          }

          if (data.status === "completed" && data.videoUrl) {
            setVideoUrl(data.videoUrl);
            setExportState("ready");
            eventSource.close();
          } else if (data.status === "failed") {
            setErrorMessage(data.error || "Kurgulama sırasında sunucu hatası oluştu.");
            setExportState("error");
            eventSource.close();
          }
        } catch (e) {
          console.error("SSE parsing error:", e);
        }
      };

      eventSource.onerror = (err) => {
        console.error("SSE connection error:", err);
        setErrorMessage("Sunucuyla bağlantı koptu. İşlem durdurulmuş olabilir.");
        setExportState("error");
        eventSource.close();
      };

    } catch (err: any) {
      console.error(err);
      setExportState("error");
      setErrorMessage(err.message || "Sunucu tabanlı video kurgulama başlatılamadı.");
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-[#121218] border border-white/10 rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col md:flex-row">
        
        {/* Left Side: Rendering Simulator Preview */}
        <div className="bg-zinc-950 p-6 flex flex-col items-center justify-center border-b md:border-b-0 md:border-r border-white/5 w-full md:w-[280px] shrink-0">
          <div className="relative w-[180px] h-[320px] rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-800 shadow-xl flex items-center justify-center">
            {exportState === "idle" && (
              <div className="text-center p-4 text-zinc-500">
                <Video className="w-10 h-10 mx-auto mb-2 text-zinc-600 animate-pulse" />
                <p className="text-xs">Kurguya Hazır</p>
              </div>
            )}

            {exportState === "loading" && (
              <div className="text-center p-4 text-indigo-400">
                <Loader2 className="w-8 h-8 mx-auto mb-2 animate-spin" />
                <p className="text-[11px] font-bold">Kaynaklar Hazırlanıyor</p>
              </div>
            )}

            {(exportState === "rendering" || exportState === "loading") && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-4 bg-zinc-950/80 text-center">
                <Loader2 className="w-12 h-12 mb-3 text-indigo-500 animate-spin" />
                <p className="text-xs font-extrabold uppercase tracking-wider text-indigo-300">Stüdyoda Kurgulanıyor</p>
                <p className="text-[10px] text-zinc-500 mt-1">Sahneler, sesler ve altyazılar FFmpeg ile birleştiriliyor.</p>
              </div>
            )}

            {exportState === "ready" && videoUrl && (
              <video 
                src={videoUrl} 
                controls 
                autoPlay
                loop
                className="absolute inset-0 w-full h-full object-cover"
              />
            )}

            {exportState === "error" && (
              <div className="text-center p-4 text-rose-500">
                <AlertCircle className="w-10 h-10 mx-auto mb-2" />
                <p className="text-xs font-bold">Kurgu Başarısız</p>
              </div>
            )}
          </div>

          {exportState === "rendering" && (
            <div className="mt-4 text-center">
              <span className="inline-flex items-center gap-1 text-[10px] bg-red-950/60 text-red-400 border border-red-800/40 px-2.5 py-0.5 rounded-full font-bold animate-pulse">
                CANLI KURGU SÜRÜYOR
              </span>
            </div>
          )}

          {exportState === "ready" && (
            <div className="mt-4 text-center">
              <span className="inline-flex items-center gap-1 text-[10px] bg-emerald-950/60 text-emerald-400 border border-emerald-800/40 px-2.5 py-0.5 rounded-full font-bold">
                HAZIR VE OYNATILABİLİR
              </span>
            </div>
          )}
        </div>

        {/* Right Side: Options and Export Status */}
        <div className="flex-1 p-6 flex flex-col justify-between">
          <div>
            {/* Header */}
            <div className="flex items-start justify-between mb-4">
              <div>
                <h3 className="text-base font-extrabold text-slate-100 flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-indigo-400" />
                  Videoyu Nihai Çıktı Olarak Al
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Sahneleri, sesleri ve altyazıları birleştirerek indirilebilir dikey video oluşturun.
                </p>
              </div>
              <button 
                onClick={handleClose}
                className="text-slate-400 hover:text-white bg-zinc-900/80 p-1.5 rounded-lg border border-white/5 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Config Options or Status */}
            {exportState === "idle" && (
              <div className="space-y-4">
                {/* Resolution Config */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">Video Çözünürlüğü</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setResolution("720p")}
                      className={`p-2.5 rounded-xl border text-xs font-bold transition-all ${
                        resolution === "720p" 
                          ? "bg-indigo-600/20 border-indigo-500 text-indigo-300" 
                          : "bg-zinc-950 border-zinc-800 text-zinc-400 hover:bg-zinc-900"
                      }`}
                    >
                      720p HD (Hızlı Kurgu)
                    </button>
                    <button
                      type="button"
                      onClick={() => setResolution("1080p")}
                      className={`p-2.5 rounded-xl border text-xs font-bold transition-all ${
                        resolution === "1080p" 
                          ? "bg-indigo-600/20 border-indigo-500 text-indigo-300" 
                          : "bg-zinc-950 border-zinc-800 text-zinc-400 hover:bg-zinc-900"
                      }`}
                    >
                      1080p Full HD (Stüdyo)
                    </button>
                  </div>
                </div>

                {/* Subtitle Style Config */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">Altyazı Tasarım Şablonu</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSubtitleStyle("tiktok")}
                      className={`p-2.5 rounded-xl border text-xs font-bold transition-all ${
                        subtitleStyle === "tiktok" 
                          ? "bg-cyan-600/20 border-cyan-500 text-cyan-300" 
                          : "bg-zinc-950 border-zinc-800 text-zinc-400 hover:bg-zinc-900"
                      }`}
                    >
                      TikTok Bold (Capsule)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubtitleStyle("neon")}
                      className={`p-2.5 rounded-xl border text-xs font-bold transition-all ${
                        subtitleStyle === "neon" 
                          ? "bg-purple-600/20 border-purple-500 text-purple-300" 
                          : "bg-zinc-950 border-zinc-800 text-zinc-400 hover:bg-zinc-900"
                      }`}
                    >
                      Neon Aura (Glow)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubtitleStyle("box")}
                      className={`p-2.5 rounded-xl border text-xs font-bold transition-all ${
                        subtitleStyle === "box" 
                          ? "bg-zinc-800 border-zinc-700 text-zinc-200" 
                          : "bg-zinc-950 border-zinc-800 text-zinc-400 hover:bg-zinc-900"
                      }`}
                    >
                      Transparan Arka Plan
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubtitleStyle("classic")}
                      className={`p-2.5 rounded-xl border text-xs font-bold transition-all ${
                        subtitleStyle === "classic" 
                          ? "bg-white/10 border-zinc-700 text-white" 
                          : "bg-zinc-950 border-zinc-800 text-zinc-400 hover:bg-zinc-900"
                      }`}
                    >
                      Klasik Sinematik (Gölge)
                    </button>
                  </div>
                </div>

                {/* Subtitle Font Config */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">Altyazı Yazı Tipi (Font)</label>
                  <select
                    value={subtitleFont}
                    onChange={(e) => setSubtitleFont(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 text-xs rounded-xl p-2.5 text-zinc-300 focus:outline-none focus:border-indigo-500"
                  >
                    <optgroup label="Standart">
                      <option value="Inter">Inter (Standart Kalın)</option>
                      <option value="Impact">Impact (Klasik Video Fontu)</option>
                    </optgroup>
                    <optgroup label="Viral & Dramatik">
                      <option value="Archivo Black">Archivo Black (CapCut Tarzı Ağır)</option>
                      <option value="Anton">Anton (Popüler Kalın Dikey)</option>
                      <option value="Bebas Neue">Bebas Neue (Dar & Uzun)</option>
                      <option value="League Spartan">League Spartan (Canva Tarzı Poster)</option>
                      <option value="Oswald">Oswald (Slim & Güçlü)</option>
                      <option value="Kanit">Kanit (Keskin ve Modern)</option>
                      <option value="Russo One">Russo One (Sert & Güçlü)</option>
                      <option value="Bangers">Bangers (Çizgi Roman)</option>
                      <option value="Luckiest Guy">Luckiest Guy (Eğlenceli Başlık)</option>
                      <option value="Alfa Slab One">Alfa Slab One (Kalın Serif)</option>
                    </optgroup>
                    <optgroup label="Modern & Şık">
                      <option value="Montserrat">Montserrat (Modern & Şık)</option>
                      <option value="Poppins">Poppins (Geometrik Kalın)</option>
                      <option value="DM Sans">DM Sans (Temiz Canva Hissi)</option>
                      <option value="Righteous">Righteous (Retro Modern)</option>
                      <option value="Barlow Condensed">Barlow Condensed (Spor & Dinamik)</option>
                      <option value="Teko">Teko (Teknolojik & Dar)</option>
                      <option value="Exo 2">Exo 2 (Fütüristik)</option>
                      <option value="Black Han Sans">Black Han Sans (Ultra Kalın)</option>
                    </optgroup>
                    <optgroup label="Eğlenceli & Farklı">
                      <option value="Lilita One">Lilita One (Yuvarlak Viral)</option>
                      <option value="Baloo 2">Baloo 2 (Yumuşak ve Kalın)</option>
                      <option value="Fredoka">Fredoka (Yumuşak & Yuvarlak)</option>
                      <option value="Press Start 2P">Press Start 2P (Pixel / Oyun)</option>
                    </optgroup>
                  </select>
                </div>

                {/* Additional Settings */}
                <div className="bg-zinc-950/50 p-3 rounded-xl border border-zinc-800/60 space-y-2">
                  <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeWatermark}
                      onChange={(e) => setIncludeWatermark(e.target.checked)}
                      className="w-4 h-4 text-indigo-600 bg-zinc-950 border-zinc-800 rounded focus:ring-indigo-500"
                    />
                    <span>"ViralStream AI" Marka Logosu Ekle (Önerilir)</span>
                  </label>
                  <p className="text-[10px] text-zinc-500 pl-6 leading-relaxed">
                    Videoya eklenen yarı şeffaf ışık marka rozeti, içeriğin yapay zeka ile üretildiğini belirtir ve viral algoritmalara yardımcı olur.
                  </p>
                </div>
              </div>
            )}

            {/* Exporting & Rendering Screen */}
            {(exportState === "loading" || exportState === "rendering") && (
              <div className="space-y-6 py-6">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-indigo-400 flex items-center gap-1.5 animate-pulse">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      {statusText}
                    </span>
                    <span className="text-zinc-300">%{progress}</span>
                  </div>
                  {/* Progress bar */}
                  <div className="w-full bg-zinc-950 rounded-full h-2.5 overflow-hidden border border-zinc-900">
                    <div 
                      className="bg-gradient-to-r from-cyan-500 via-indigo-500 to-purple-500 h-2.5 rounded-full transition-all duration-300"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>

                <div className="bg-amber-950/20 border border-amber-900/40 p-3.5 rounded-xl flex gap-3 text-amber-300 text-xs">
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    <strong>Önemli Kurgu Uyarısı:</strong> Sunucu tabanlı yüksek kalitede video oluşturuluyor. Kurgulama işlemi tamamlanana kadar <strong>bu sekmeyi kapatmayın</strong>.
                  </p>
                </div>
              </div>
            )}

            {/* Complete / Ready Screen */}
            {exportState === "ready" && videoUrl && (
              <div className="space-y-4 py-4 text-center md:text-left">
                <div className="bg-emerald-950/20 border border-emerald-900/40 p-4 rounded-xl flex flex-col md:flex-row gap-3 text-emerald-300 text-xs items-center">
                  <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
                  <div>
                    <p className="font-bold text-sm">Tebrikler! Kurgu Başarıyla Tamamlandı.</p>
                    <p className="leading-relaxed text-zinc-400 mt-0.5">
                      Tüm sahneler, altyazılar ve yapay zeka ses kayıtları tek bir dikey video dosyası halinde birleştirildi. Artık indirmeye hazırsınız.
                    </p>
                  </div>
                </div>

                <div className="bg-zinc-950 p-3.5 rounded-xl border border-zinc-850 space-y-1">
                  <div className="flex justify-between text-xs text-zinc-400">
                    <span>Video Boyutu:</span>
                    <span className="font-bold text-zinc-300">{resolution === "1080p" ? "1080 x 1920 (Full HD)" : "720 x 1280 (HD)"}</span>
                  </div>
                  <div className="flex justify-between text-xs text-zinc-400">
                    <span>Sahne Sayısı:</span>
                    <span className="font-bold text-zinc-300">{script.scenes.length} Sahne</span>
                  </div>
                </div>
              </div>
            )}

            {/* Error Screen */}
            {exportState === "error" && (
              <div className="space-y-4 py-6">
                <div className="bg-red-950/20 border border-red-900/40 p-4 rounded-xl flex gap-3 text-rose-300 text-xs items-start">
                  <AlertCircle className="w-5 h-5 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-bold">Bir Hata Gerçekleşti</p>
                    <p className="leading-relaxed text-zinc-400 mt-1">{errorMessage}</p>
                  </div>
                </div>
                <button
                  onClick={startExport}
                  className="w-full bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-xs py-2.5 rounded-xl transition-all"
                >
                  Yeniden Dene
                </button>
              </div>
            )}
          </div>

          {/* Action Footer */}
          <div className="border-t border-zinc-850 pt-4 mt-6 flex gap-3">
            <button
              onClick={handleClose}
              className="flex-1 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 font-bold text-xs py-3 rounded-xl transition-all"
            >
              Kapat
            </button>

            {exportState === "idle" && (
              <button
                onClick={startExport}
                className="flex-2 bg-gradient-to-r from-indigo-600 via-indigo-600 to-purple-600 hover:opacity-90 text-white font-extrabold text-xs py-3 rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Video className="w-4 h-4" />
                Derleme ve Kurgu İşlemini Başlat
              </button>
            )}

            {exportState === "ready" && videoUrl && (
              <a
                href={videoUrl}
                download={`${script.title.toLowerCase().replace(/\s+/g, "-")}-export.mp4`}
                className="flex-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-extrabold text-xs py-3 rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 text-center"
              >
                <Download className="w-4 h-4" />
                Nihai Videoyu Bilgisayara İndir
              </a>
            )}
          </div>

        </div>

      </div>
    </div>
  );
}

