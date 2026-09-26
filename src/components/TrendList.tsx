import React, { useState, useEffect } from "react";
import { Trend } from "../types";
import { Flame, Compass, Activity, Zap, Video, AlertCircle, RefreshCw } from "lucide-react";
import { motion } from "motion/react";

interface TrendListProps {
  onSelectTrend: (trendTitle: string, suggestedPlatform: string) => void;
}

export default function TrendList({ onSelectTrend }: TrendListProps) {
  const [trends, setTrends] = useState<Trend[]>([]);
  const [platform, setPlatform] = useState<string>("all");
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchTrends = async (selectedPlatform: string) => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/trends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ platform: selectedPlatform })
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const detailedMsg = errorData.details || errorData.error || "Trendler yüklenirken sunucu hatası oluştu.";
        throw new Error(detailedMsg);
      }
      const data = await response.json();
      if (data.trends && Array.isArray(data.trends)) {
        setTrends(data.trends);
      } else {
        setTrends([]);
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Yapay zeka trend analizi alınamadı.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTrends(platform);
  }, [platform]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-zinc-900/60 border border-zinc-800 p-4 rounded-xl">
        <div>
          <h2 className="text-xl font-semibold text-zinc-100 flex items-center gap-2">
            <Compass className="w-5 h-5 text-indigo-400" />
            Yapay Zeka Viral Trend Kaşifi
          </h2>
          <p className="text-sm text-zinc-400">
            TikTok, Reels ve YouTube Shorts için güncel yapay zeka analizli Türkçe trend konular
          </p>
        </div>
        
        <div className="flex items-center gap-2">
          <select
            id="trend-platform-select"
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
            disabled={loading}
            className="bg-zinc-950 border border-zinc-800 text-zinc-200 text-sm rounded-lg px-3 py-2 outline-none focus:border-indigo-500 transition-colors"
          >
            <option value="all">Tüm Platformlar</option>
            <option value="TikTok">TikTok</option>
            <option value="Instagram Reels">Instagram Reels</option>
            <option value="YouTube Shorts">YouTube Shorts</option>
          </select>

          <button
            id="refresh-trends-btn"
            onClick={() => fetchTrends(platform)}
            disabled={loading}
            className="p-2 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 text-zinc-200 rounded-lg border border-zinc-700 transition-all flex items-center justify-center"
            title="Trendleri Yenile"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-indigo-400" : ""}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-950/40 border border-red-900/50 p-4 rounded-xl flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-medium text-red-200">Hata Oluştu</h3>
            <p className="text-xs text-red-400/90 mt-1">{error}</p>
            <button
              onClick={() => fetchTrends(platform)}
              className="mt-2 text-xs font-semibold text-red-300 hover:underline"
            >
              Yeniden Dene
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((idx) => (
            <div key={idx} className="bg-zinc-900/40 border border-zinc-800/80 p-5 rounded-2xl h-64 flex flex-col justify-between animate-pulse">
              <div className="space-y-3">
                <div className="h-4 bg-zinc-800 rounded w-1/3"></div>
                <div className="h-6 bg-zinc-800 rounded w-3/4"></div>
                <div className="h-4 bg-zinc-800 rounded w-5/6"></div>
                <div className="h-4 bg-zinc-800 rounded w-1/2"></div>
              </div>
              <div className="h-8 bg-zinc-800 rounded w-full"></div>
            </div>
          ))}
        </div>
      ) : trends.length === 0 && !error ? (
        <div className="text-center py-12 bg-zinc-900/20 border border-dashed border-zinc-800 rounded-2xl">
          <Compass className="w-12 h-12 text-zinc-600 mx-auto mb-3" />
          <p className="text-zinc-400 text-sm">Hiç trend bulunamadı.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {trends.map((trend, index) => {
            const platformGlow = 
              trend.suggestedPlatform.toLowerCase().includes("tiktok") ? "shadow-cyan-950/20 hover:border-cyan-500/30" :
              trend.suggestedPlatform.toLowerCase().includes("instagram") ? "shadow-pink-950/20 hover:border-pink-500/30" :
              "shadow-red-950/20 hover:border-red-500/30";

            const badgeColor = 
              trend.suggestedPlatform.toLowerCase().includes("tiktok") ? "bg-cyan-950/40 text-cyan-400 border-cyan-800/50" :
              trend.suggestedPlatform.toLowerCase().includes("instagram") ? "bg-pink-950/40 text-pink-400 border-pink-800/50" :
              "bg-red-950/40 text-red-400 border-red-800/50";

            return (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: index * 0.05 }}
                className={`flex flex-col justify-between bg-zinc-900/40 backdrop-blur-sm border border-zinc-800/80 rounded-2xl p-5 hover:bg-zinc-900/60 transition-all duration-300 shadow-md ${platformGlow}`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className={`text-[11px] font-semibold tracking-wider px-2.5 py-0.5 rounded-full border ${badgeColor}`}>
                      {trend.suggestedPlatform}
                    </span>
                    <div className="flex items-center gap-1 text-[11px] text-amber-400 font-medium bg-amber-950/30 border border-amber-900/40 px-2 py-0.5 rounded-full">
                      <Flame className="w-3 h-3 fill-amber-400" />
                      {trend.popularity}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-zinc-100 line-clamp-2 leading-snug">
                      {trend.title}
                    </h3>
                    <span className="text-[11px] font-semibold text-indigo-400 uppercase tracking-wider block mt-1.5">
                      {trend.category}
                    </span>
                  </div>

                  <p className="text-xs text-zinc-400 line-clamp-3 leading-relaxed">
                    {trend.description}
                  </p>

                  <div className="pt-2 border-t border-zinc-800/50 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs text-zinc-300">
                      <Activity className="w-3.5 h-3.5 text-zinc-500" />
                      <span className="text-zinc-500 text-[11px]">Önerilen Tempo:</span>
                      <span className="font-medium">{trend.videoTempo}</span>
                    </div>
                    
                    <div className="bg-zinc-950/50 rounded-lg p-2.5 border border-zinc-800/50">
                      <div className="flex items-center gap-1 text-[10px] font-bold text-emerald-400 uppercase tracking-wider mb-1">
                        <Zap className="w-3 h-3 fill-emerald-400" />
                        Giriş Çengeli (Viral Hook)
                      </div>
                      <p className="text-xs text-zinc-300 italic font-medium leading-relaxed">
                        "{trend.viralHook}"
                      </p>
                    </div>
                  </div>
                </div>

                <button
                  id={`use-trend-btn-${index}`}
                  onClick={() => onSelectTrend(trend.title, trend.suggestedPlatform)}
                  className="mt-5 w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-zinc-100 font-medium text-xs py-2 px-4 rounded-xl transition-all shadow-lg hover:shadow-indigo-600/10 hover:translate-y-[-1px] cursor-pointer"
                >
                  <Video className="w-3.5 h-3.5" />
                  Bu Konu ile Video Üret
                </button>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
