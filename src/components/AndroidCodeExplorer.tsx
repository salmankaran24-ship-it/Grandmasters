import React, { useMemo, useState } from 'react';
import {
  ALL_ANDROID_FILES,
  DELIVERABLE_LABELS,
  downloadAndroidProjectZip,
  type AndroidSourceFile,
} from '../data/android';
import { Copy, Check, Download, Search, FileCode2 } from 'lucide-react';

export const AndroidCodeExplorer: React.FC = () => {
  const [selectedPath, setSelectedPath] = useState<string>(ALL_ANDROID_FILES[0].path);
  const [query, setQuery] = useState('');
  const [activeDeliverable, setActiveDeliverable] = useState<number | 'all'>('all');
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState(false);

  const filteredFiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_ANDROID_FILES.filter((f) => {
      if (activeDeliverable !== 'all' && f.deliverable !== activeDeliverable) return false;
      if (!q) return true;
      return (
        f.path.toLowerCase().includes(q) ||
        f.module.toLowerCase().includes(q) ||
        f.summary.toLowerCase().includes(q)
      );
    });
  }, [query, activeDeliverable]);

  const activeFile: AndroidSourceFile = useMemo(() => {
    return (
      filteredFiles.find((f) => f.path === selectedPath) ??
      filteredFiles[0] ??
      ALL_ANDROID_FILES[0]
    );
  }, [filteredFiles, selectedPath]);

  const groupedByModule = useMemo(() => {
    const map = new Map<string, AndroidSourceFile[]>();
    for (const f of filteredFiles) {
      const list = map.get(f.module) ?? [];
      list.push(f);
      map.set(f.module, list);
    }
    return Array.from(map.entries());
  }, [filteredFiles]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(activeFile.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      await downloadAndroidProjectZip();
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-white/8">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Android Kotlin & Compose Codebase
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Complete multi-module Clean Architecture source files covering all nine deliverables — zero stubbed core rules, ready to inspect or export as a Gradle project ZIP.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExport}
          disabled={exporting}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          {exporting ? 'Preparing ZIP...' : 'Download Android ZIP'}
        </button>
      </div>

      {/* Deliverable Filter Buttons */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setActiveDeliverable('all')}
          className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            activeDeliverable === 'all'
              ? 'bg-slate-900 text-white dark:bg-emerald-600'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-[#192027] dark:text-slate-300 dark:hover:bg-[#232C36]'
          }`}
        >
          All Modules ({ALL_ANDROID_FILES.length})
        </button>
        {Object.keys(DELIVERABLE_LABELS).map((k) => {
          const num = Number(k);
          return (
            <button
              key={num}
              type="button"
              onClick={() => setActiveDeliverable(num)}
              title={DELIVERABLE_LABELS[num]}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                activeDeliverable === num
                  ? 'bg-slate-900 text-white dark:bg-emerald-600'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-[#192027] dark:text-slate-300 dark:hover:bg-[#232C36]'
              }`}
            >
              {num}. {DELIVERABLE_LABELS[num].split(',')[0]}
            </button>
          );
        })}
      </div>

      {/* Explorer Split */}
      <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-5 items-start">
        <aside className="bg-white dark:bg-[#151A20] border border-slate-200 dark:border-white/8 rounded-xl p-4 space-y-4">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter files or modules..."
              className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1216] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          <div className="space-y-4 max-h-[580px] overflow-y-auto pr-1">
            {groupedByModule.map(([mod, files]) => (
              <div key={mod} className="space-y-1">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 px-2">
                  {mod}
                </p>
                {files.map((file) => {
                  const shortName = file.path.split('/').pop() ?? file.path;
                  const active = activeFile.path === file.path;
                  return (
                    <button
                      key={file.path}
                      type="button"
                      onClick={() => setSelectedPath(file.path)}
                      className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-xs transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-medium'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
                      }`}
                    >
                      <FileCode2 className="w-3.5 h-3.5 shrink-0 opacity-75" />
                      <span className="truncate">{shortName}</span>
                    </button>
                  );
                })}
              </div>
            ))}
            {groupedByModule.length === 0 && (
              <p className="text-xs text-slate-500 dark:text-slate-400 px-2 py-4 text-center">
                No files match “{query}”.
              </p>
            )}
          </div>
        </aside>

        {/* Source viewer */}
        <section className="bg-white dark:bg-[#151A20] border border-slate-200 dark:border-white/8 rounded-xl overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-white/8">
            <div className="min-w-0">
              <p className="font-mono text-xs text-slate-800 dark:text-slate-200 truncate">
                {activeFile.path}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {activeFile.summary}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy file'}
            </button>
          </div>
          <div className="bg-[#0B0F13] text-[#E6EDF3] overflow-auto max-h-[600px]">
            <pre className="p-5 font-mono text-[12.5px] leading-relaxed tabular-nums">
              <code>
                {activeFile.code.split('\n').map((line, i) => (
                  <div key={i} className="table-row">
                    <span className="table-cell select-none pr-4 text-right text-slate-500/70 w-10">
                      {i + 1}
                    </span>
                    <span className="table-cell whitespace-pre">{line}</span>
                  </div>
                ))}
              </code>
            </pre>
          </div>
        </section>
      </div>
    </div>
  );
};
