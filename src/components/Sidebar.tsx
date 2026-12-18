import React, { useEffect, useState } from 'react';
import {
  Archive,
  BookMarked,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  FileDown,
  FolderPlus,
  HardDriveDownload,
  Trash2
} from 'lucide-react';
import {
  BookmarkItem,
  DownloadItem,
  HistoryItem,
  OfflinePageEntry,
  ReadingListItem,
  ResearchFolder
} from '../../shared/types';

export type SidebarSection = 'bookmarks' | 'reading' | 'history' | 'downloads' | 'vault' | 'offline';

interface SidebarProps {
  bookmarks: BookmarkItem[];
  readingList: ReadingListItem[];
  history: HistoryItem[];
  downloads: DownloadItem[];
  researchFolders: ResearchFolder[];
  offlinePages: OfflinePageEntry[];
  activeSection?: SidebarSection;
  onNavigate: (url: string) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  bookmarks,
  readingList,
  history,
  downloads,
  researchFolders,
  offlinePages,
  activeSection = 'bookmarks',
  onNavigate
}) => {
  const [section, setSection] = useState<SidebarSection>(activeSection);
  const [newFolderName, setNewFolderName] = useState('');

  useEffect(() => {
    setSection(activeSection);
  }, [activeSection]);

  return (
    <aside className="sidebar">
      <div className="sidebar-tabs">
        <button
          type="button"
          className={`sidebar-tab-btn ${section === 'bookmarks' ? 'active' : ''}`}
          onClick={() => setSection('bookmarks')}
        >
          <BookMarked size={15} />
          <span>Bookmarks</span>
        </button>
        <button
          type="button"
          className={`sidebar-tab-btn ${section === 'reading' ? 'active' : ''}`}
          onClick={() => setSection('reading')}
        >
          <BookOpen size={15} />
          <span>Reading</span>
        </button>
        <button
          type="button"
          className={`sidebar-tab-btn ${section === 'history' ? 'active' : ''}`}
          onClick={() => setSection('history')}
        >
          <Clock size={15} />
          <span>History</span>
        </button>
        <button
          type="button"
          className={`sidebar-tab-btn ${section === 'downloads' ? 'active' : ''}`}
          onClick={() => setSection('downloads')}
        >
          <Download size={15} />
          <span>Files</span>
        </button>
        <button
          type="button"
          className={`sidebar-tab-btn ${section === 'vault' ? 'active' : ''}`}
          onClick={() => setSection('vault')}
        >
          <Archive size={15} />
          <span>Vault</span>
        </button>
        <button
          type="button"
          className={`sidebar-tab-btn ${section === 'offline' ? 'active' : ''}`}
          onClick={() => setSection('offline')}
        >
          <HardDriveDownload size={15} />
          <span>Offline</span>
        </button>
      </div>

      <div className="sidebar-list">
        {section === 'bookmarks' && (
          <>
            {bookmarks.length === 0 && (
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', padding: 12 }}>
                No bookmarks saved yet.
              </div>
            )}
            {bookmarks.map((bm) => (
              <div key={bm.id} className="sidebar-item">
                <button
                  type="button"
                  style={{ flex: 1, minWidth: 0, textAlign: 'left' }}
                  onClick={() => onNavigate(bm.url)}
                >
                  <div className="sidebar-item-title">{bm.title}</div>
                  <div className="sidebar-item-sub">{bm.url}</div>
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 24, height: 24 }}
                  onClick={() => window.safariAPI.removeBookmark(bm.id)}
                  title="Delete Bookmark"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </>
        )}

        {section === 'reading' && (
          <>
            {readingList.length === 0 && (
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', padding: 12 }}>
                Right-click the Star button on any page to save it to your Reading List.
              </div>
            )}
            {readingList.map((item) => (
              <div key={item.id} className="sidebar-item" style={{ opacity: item.isRead ? 0.6 : 1 }}>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 24, height: 24 }}
                  onClick={() => window.safariAPI.toggleReadingListRead(item.id)}
                  title={item.isRead ? 'Mark Unread' : 'Mark as Read'}
                >
                  <CheckCircle2 size={14} color={item.isRead ? 'var(--shield-green)' : undefined} />
                </button>
                <button
                  type="button"
                  style={{ flex: 1, minWidth: 0, textAlign: 'left' }}
                  onClick={() => onNavigate(item.url)}
                >
                  <div className="sidebar-item-title">{item.title}</div>
                  <div className="sidebar-item-sub">{item.url}</div>
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 24, height: 24 }}
                  onClick={() => window.safariAPI.removeReadingList(item.id)}
                  title="Remove"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </>
        )}

        {section === 'history' && (
          <>
            {history.length > 0 && (
              <button
                type="button"
                className="pill-btn"
                style={{ marginBottom: 6, alignSelf: 'flex-end', fontSize: 11.5 }}
                onClick={() => window.safariAPI.clearHistory()}
              >
                Clear History
              </button>
            )}
            {history.length === 0 && (
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', padding: 12 }}>
                No browsing history.
              </div>
            )}
            {history.map((item) => (
              <button
                key={item.id}
                type="button"
                className="sidebar-item"
                onClick={() => onNavigate(item.url)}
              >
                <div className="sidebar-item-meta">
                  <div className="sidebar-item-title">{item.title}</div>
                  <div className="sidebar-item-sub">{item.url}</div>
                </div>
              </button>
            ))}
          </>
        )}

        {section === 'downloads' && (
          <>
            {downloads.length === 0 && (
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', padding: 12 }}>
                No downloads in this session.
              </div>
            )}
            {downloads.map((dl) => (
              <div key={dl.id} className="sidebar-item">
                <div className="sidebar-item-meta">
                  <div className="sidebar-item-title">{dl.filename}</div>
                  <div className="sidebar-item-sub">
                    {dl.state} • {Math.round(dl.receivedBytes / 1024)} KB
                  </div>
                </div>
              </div>
            ))}
          </>
        )}

        {section === 'vault' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 6 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                type="text"
                placeholder="New research folder..."
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                style={{
                  flex: 1,
                  padding: '6px 8px',
                  borderRadius: 7,
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-url-bar)',
                  fontSize: 12
                }}
              />
              <button
                type="button"
                className="pill-btn primary"
                onClick={() => {
                  if (!newFolderName.trim()) return;
                  window.safariAPI.createResearchFolder(newFolderName.trim());
                  setNewFolderName('');
                }}
                title="Create Research Folder"
              >
                <FolderPlus size={13} />
              </button>
            </div>

            {researchFolders.map((folder) => (
              <div key={folder.id} className="glass-card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {folder.name} ({folder.clips.length})
                  </div>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 24, height: 24 }}
                      onClick={() => window.safariAPI.exportResearchMarkdown(folder.id)}
                      title="Export Folder to .md"
                    >
                      <FileDown size={13} />
                    </button>
                    {researchFolders.length > 1 && (
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 24, height: 24 }}
                        onClick={() => window.safariAPI.deleteResearchFolder(folder.id)}
                        title="Delete Folder"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>

                {folder.clips.length === 0 ? (
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                    No clips yet. Select text and right-click → Clip to Research Vault.
                  </div>
                ) : (
                  folder.clips.map((clip) => (
                    <div
                      key={clip.id}
                      style={{
                        padding: '6px 8px',
                        borderRadius: 7,
                        background: 'var(--bg-url-bar)',
                        fontSize: 11.5,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 3
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                        <button
                          type="button"
                          onClick={() => onNavigate(clip.url)}
                          style={{
                            textAlign: 'left',
                            fontWeight: 600,
                            color: 'var(--accent)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            flex: 1
                          }}
                        >
                          {clip.title || clip.url}
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 20, height: 20 }}
                          onClick={() => window.safariAPI.removeResearchClip(folder.id, clip.id)}
                          title="Delete Clip"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                      <div style={{ color: 'var(--text-primary)', fontStyle: 'italic' }}>
                        &ldquo;{clip.quote.slice(0, 140)}{clip.quote.length > 140 ? '...' : ''}&rdquo;
                      </div>
                      {clip.aiSummary && (
                        <div style={{ color: 'var(--text-secondary)', fontSize: 11 }}>
                          AI: {clip.aiSummary}
                        </div>
                      )}
                      <div style={{ fontSize: 10.5, color: 'var(--text-tertiary)' }}>
                        {new Date(clip.createdAt).toLocaleString()}
                      </div>
                    </div>
                  ))
                )}
              </div>
            ))}
          </div>
        )}

        {section === 'offline' && (
          <>
            {offlinePages.length === 0 && (
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', padding: 12 }}>
                No offline pages saved yet. Click Save for Offline Reading in the toolbar.
              </div>
            )}
            {offlinePages.map((pg) => (
              <div key={pg.id} className="sidebar-item">
                <button
                  type="button"
                  style={{ flex: 1, minWidth: 0, textAlign: 'left' }}
                  onClick={() => onNavigate('file:///' + pg.filePath.replace(/\\/g, '/'))}
                >
                  <div className="sidebar-item-title">{pg.title}</div>
                  <div className="sidebar-item-sub">
                    {new Date(pg.savedAt).toLocaleDateString()} • {pg.sizeBytes ? `${Math.round(pg.sizeBytes / 1024)} KB` : 'MHTML'}
                  </div>
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 24, height: 24 }}
                  onClick={() => window.safariAPI.removeOfflinePage(pg.id)}
                  title="Delete Offline Copy"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </>
        )}
      </div>
    </aside>
  );
};
