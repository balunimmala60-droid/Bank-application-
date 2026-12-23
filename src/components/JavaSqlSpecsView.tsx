import React, { useState } from 'react';
import { Copy, Check, Download } from 'lucide-react';
import { JAVA_SQL_BLUEPRINTS, type BlueprintFile } from '../data/javaSqlBlueprints.ts';

export const JavaSqlSpecsView: React.FC = () => {
  const [selectedId, setSelectedId] = useState<string>(JAVA_SQL_BLUEPRINTS[0].id);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const activeFile: BlueprintFile =
    JAVA_SQL_BLUEPRINTS.find((f) => f.id === selectedId) ?? JAVA_SQL_BLUEPRINTS[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopiedId(activeFile.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Fallback ignored cleanly
    }
  };

  const handleDownload = () => {
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Java &amp; SQL Architecture Blueprints</h2>
        <p className="text-sm text-slate-500 mt-0.5 max-w-3xl">
          Downloadable Java 21, Spring Boot 3, JDBC PreparedStatement, and PostgreSQL DDL source
          files implementing the exact normalized schema and row-locked transfer logic powering this
          application.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* File List */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
          {JAVA_SQL_BLUEPRINTS.map((file) => {
            const isActive = file.id === activeFile.id;
            return (
              <button
                key={file.id}
                type="button"
                onClick={() => setSelectedId(file.id)}
                className={`w-full text-left px-5 py-4 transition-colors cursor-pointer ${
                  isActive ? 'bg-[#0F2942] text-white' : 'bg-white text-slate-900 hover:bg-slate-50'
                }`}
              >
                <p className="font-mono text-sm font-medium truncate">{file.filename}</p>
                <p
                  className={`mt-1 text-xs ${
                    isActive ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  {file.layer} · {file.language}
                </p>
              </button>
            );
          })}
        </div>

        {/* Code Viewer */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="font-mono text-sm font-semibold text-slate-900">
                {activeFile.filename}
              </p>
              <p className="text-xs text-slate-500 mt-0.5 max-w-xl">{activeFile.description}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedId === activeFile.id ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-700" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2942] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#163959] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" /> Download
              </button>
            </div>
          </div>

          <div className="overflow-x-auto bg-[#0B1220] p-6">
            <pre className="text-xs leading-relaxed font-mono text-slate-200 whitespace-pre">
              <code>{activeFile.content}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
