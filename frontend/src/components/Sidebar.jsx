import {
  NotebookPen,
  User,
  LogOut,
  Upload,
  Trash2,
  Download,
  Plus,
  X,
  FileText,
  FileDown,
  FileJson,
} from 'lucide-react';

const sidebarItemClass =
  'w-full flex items-center gap-2.5 px-3 h-9 text-sm text-muted hover:bg-card hover:text-ink rounded-lg transition cursor-pointer';

const Sidebar = ({
  user,
  notesCount,
  trashCount,
  isTrashView,
  sidebarOpen,
  onCloseSidebar,
  onNewNote,
  onSwitchView,
  onExportPDF,
  onExportWord,
  onExportJSON,
  onImportClick,
  fileInputRef,
  onImport,
  onOpenProfile,
  onLogout,
}) => {
  const userInitial = (user?.name || 'U').trim().charAt(0).toUpperCase();

  return (
    <>
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close sidebar"
          tabIndex={-1}
          className="no-print fixed inset-0 z-30 bg-black/40 lg:hidden cursor-default"
          onClick={onCloseSidebar}
        />
      )}

      <aside
        className={`no-print fixed lg:sticky top-0 left-0 z-40 h-screen w-60 shrink-0 bg-panel border-r border-line flex-col justify-between p-4 transition-transform duration-200 ${
          sidebarOpen ? 'flex translate-x-0' : 'hidden lg:flex -translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="space-y-5">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-ink text-canvas flex items-center justify-center shrink-0">
                <NotebookPen className="w-4 h-4" />
              </div>
              <span className="text-[15px] font-semibold text-ink tracking-tight">
                Notes
              </span>
            </div>
            <button
              type="button"
              onClick={onCloseSidebar}
              aria-label="Close sidebar"
              className="lg:hidden p-1 text-muted hover:text-ink cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onNewNote}
            className="w-full inline-flex items-center justify-center gap-2 h-10 px-4 text-sm font-medium bg-ink text-canvas hover:opacity-90 rounded-lg transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Note
          </button>

          <nav className="space-y-1">
            <p className="px-2 text-[11px] font-semibold text-muted uppercase tracking-wider mb-2">
              Workspace
            </p>
            <button
              type="button"
              onClick={() => onSwitchView('notes')}
              aria-current={!isTrashView ? 'page' : undefined}
              className={`w-full flex items-center justify-between px-3 h-9 rounded-lg border text-sm font-medium transition cursor-pointer ${
                !isTrashView
                  ? 'bg-card border-line text-ink'
                  : 'border-transparent text-muted hover:bg-card hover:text-ink'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <FileText className={`w-4 h-4 ${!isTrashView ? 'text-accent' : ''}`} />
                All Notes
              </span>
              <span className="text-[11px] px-1.5 py-0.5 rounded-md bg-panel text-muted">
                {notesCount}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onSwitchView('trash')}
              aria-current={isTrashView ? 'page' : undefined}
              className={`w-full flex items-center justify-between px-3 h-9 rounded-lg border text-sm font-medium transition cursor-pointer ${
                isTrashView
                  ? 'bg-card border-line text-ink'
                  : 'border-transparent text-muted hover:bg-card hover:text-ink'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <Trash2 className={`w-4 h-4 ${isTrashView ? 'text-danger' : ''}`} />
                Trash
              </span>
              <span className="text-[11px] px-1.5 py-0.5 rounded-md bg-panel text-muted">
                {trashCount}
              </span>
            </button>
          </nav>

          <div className="space-y-0.5">
            <p className="px-2 text-[11px] font-semibold text-muted uppercase tracking-wider mb-2">
              Data
            </p>
            <button type="button" onClick={onExportPDF} className={sidebarItemClass}>
              <FileDown className="w-4 h-4" />
              Export PDF
            </button>
            <button
              type="button"
              onClick={() => {
                onExportWord();
                onCloseSidebar();
              }}
              className={sidebarItemClass}
            >
              <Download className="w-4 h-4" />
              Export Word (.doc)
            </button>
            <button
              type="button"
              onClick={() => {
                onExportJSON();
                onCloseSidebar();
              }}
              className={sidebarItemClass}
            >
              <FileJson className="w-4 h-4" />
              Backup JSON
            </button>
            <button type="button" onClick={onImportClick} className={sidebarItemClass}>
              <Upload className="w-4 h-4" />
              Import JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={onImport}
              hidden
            />
          </div>
        </div>

        <div className="pt-4 border-t border-line space-y-3">
          <div className="flex items-center gap-3 px-1">
            <div className="w-9 h-9 rounded-full bg-card border border-line text-ink text-sm font-semibold flex items-center justify-center shrink-0">
              {userInitial}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink leading-snug break-words">
                {user?.name || 'User'}
              </p>
              <p
                title={user?.email || ''}
                className="text-[11px] text-muted leading-snug truncate"
              >
                {user?.email || ''}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                onOpenProfile();
                onCloseSidebar();
              }}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-2.5 text-xs font-medium text-ink bg-card border border-line hover:bg-canvas rounded-lg transition cursor-pointer"
            >
              <User className="w-3.5 h-3.5" />
              Profile
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-2.5 text-xs font-medium text-danger bg-danger-soft hover:opacity-85 rounded-lg transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
