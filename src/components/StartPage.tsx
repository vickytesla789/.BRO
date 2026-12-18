import React, { useState } from 'react';
import { LayoutGrid, Lock, Pencil, Plus, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import {
  BookmarkItem,
  BrowserSettings,
  PrivacyStats,
  ReadingListItem
} from '../../shared/types';
import { DotBrandIcon } from './DotBrandIcon';

interface StartPageProps {
  isPrivate: boolean;
  tabCount: number;
  bookmarks: BookmarkItem[];
  readingList: ReadingListItem[];
  privacyStats: PrivacyStats;
  settings: BrowserSettings;
  onNavigate: (url: string) => void;
  onOpenSettings: () => void;
  onOpenTabOverview: () => void;
}

export const StartPage: React.FC<StartPageProps> = ({
  isPrivate,
  tabCount,
  bookmarks,
  readingList,
  privacyStats,
  settings,
  onNavigate,
  onOpenSettings,
  onOpenTabOverview
}) => {
  const [editingFav, setEditingFav] = useState<{ id: string | null; title: string; url: string } | null>(null);

  const topDomains = Object.entries(privacyStats.blockedDomains)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);

  const handleSaveFavorite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFav || !editingFav.title.trim() || !editingFav.url.trim()) return;
    let formattedUrl = editingFav.url.trim();
    if (!/^https?:\/\//i.test(formattedUrl)) {
      formattedUrl = 'https://' + formattedUrl;
    }

    if (editingFav.id) {
      await window.safariAPI.updateBookmark(editingFav.id, editingFav.title.trim(), formattedUrl);
    } else {
      await window.safariAPI.addBookmark({
        title: editingFav.title.trim(),
        url: formattedUrl,
        folder: 'Favorites'
      });
    }
    setEditingFav(null);
  };

  const hasCustomWallpaper = settings.wallpaperId === 'custom' && Boolean(settings.customWallpaperDataUrl);

  return (
    <div
      className={`start-page ${hasCustomWallpaper ? '' : `wall-${settings.wallpaperId}`}`}
      style={{
        position: 'relative',
        paddingTop: 58,
        paddingBottom: 120,
        backgroundImage: hasCustomWallpaper ? `url(${settings.customWallpaperDataUrl})` : undefined
      }}
    >
      {/* Universal Glass Layer on top of Wallpaper */}
      <div className="wallpaper-glass-layer" />

      {/* Top-Right End: Favorites Add & Customize */}
      <div
        style={{
          position: 'absolute',
          top: 16,
          right: 24,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          zIndex: 12
        }}
      >
        {settings.showFavoritesOnStart && (
          <button
            type="button"
            className="glass-card"
            style={{
              padding: '7px 14px',
              borderRadius: 999,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 12.5,
              fontWeight: 600
            }}
            onClick={() => setEditingFav({ id: null, title: '', url: '' })}
          >
            <Plus size={13} />
            Add Favorite
          </button>
        )}
        <button
          type="button"
          className="glass-card"
          style={{
            padding: '7px 14px',
            borderRadius: 999,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 12.5,
            fontWeight: 600
          }}
          onClick={onOpenSettings}
        >
          <SlidersHorizontal size={13} />
          Customize
        </button>
      </div>

      <div className="start-container">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4, alignSelf: 'flex-start' }}>
          <DotBrandIcon size={34} />
          <span style={{ fontSize: 19, fontWeight: 800, letterSpacing: '0.02em' }}>.BROWSER</span>
        </div>

        {isPrivate && (
          <div className="glass-card" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <Lock size={24} color="#bf5af2" />
            <div>
              <div style={{ fontSize: 16, fontWeight: 700 }}>Private Browsing Enabled</div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                .BROWSER won&apos;t remember pages you visit, search history, or cookies in this Tab Group after you close it.
              </div>
            </div>
          </div>
        )}

        {settings.showFavoritesOnStart && (
          <section>
            <h2 className="start-section-title">Favorites</h2>

            {editingFav && (
              <form
                onSubmit={handleSaveFavorite}
                className="glass-card"
                style={{
                  padding: 12,
                  marginBottom: 14,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  flexWrap: 'wrap'
                }}
              >
                <input
                  type="text"
                  placeholder="Title (e.g. YouTube)"
                  value={editingFav.title}
                  onChange={(e) => setEditingFav({ ...editingFav, title: e.target.value })}
                  style={{
                    flex: '1 1 160px',
                    padding: '7px 10px',
                    borderRadius: 8,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-url-bar)',
                    fontSize: 12.5,
                    outline: 'none'
                  }}
                />
                <input
                  type="text"
                  placeholder="URL (e.g. https://youtube.com)"
                  value={editingFav.url}
                  onChange={(e) => setEditingFav({ ...editingFav, url: e.target.value })}
                  style={{
                    flex: '2 1 240px',
                    padding: '7px 10px',
                    borderRadius: 8,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-url-bar)',
                    fontSize: 12.5,
                    outline: 'none'
                  }}
                />
                <button type="submit" className="pill-btn primary">
                  {editingFav.id ? 'Save' : 'Add'}
                </button>
                <button type="button" className="pill-btn" onClick={() => setEditingFav(null)}>
                  Cancel
                </button>
              </form>
            )}

            <div className="favorites-grid">
              {bookmarks.slice(0, 12).map((bm) => (
                <div
                  key={bm.id}
                  className="fav-tile"
                  style={{ cursor: 'pointer' }}
                  onClick={() => onNavigate(bm.url)}
                >
                  <div className="fav-actions" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="fav-action-btn"
                      onClick={() => setEditingFav({ id: bm.id, title: bm.title, url: bm.url })}
                      title="Edit Favorite"
                    >
                      <Pencil size={10} />
                    </button>
                    <button
                      type="button"
                      className="fav-action-btn"
                      onClick={() => window.safariAPI.removeBookmark(bm.id)}
                      title="Remove Favorite"
                    >
                      <X size={10} />
                    </button>
                  </div>
                  <div className="fav-icon-box">
                    {(bm.title || 'W').slice(0, 1).toUpperCase()}
                  </div>
                  <span className="fav-label">{bm.title}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {settings.showReadingListOnStart && readingList.length > 0 && (
          <section>
            <h2 className="start-section-title">Reading List</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12 }}>
              {readingList.slice(0, 4).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="glass-card"
                  style={{ textAlign: 'left', cursor: 'pointer' }}
                  onClick={() => onNavigate(item.url)}
                >
                  <div style={{ fontSize: 13.5, fontWeight: 600, marginBottom: 4 }}>{item.title}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {item.url}
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Minimal Privacy Report on Bottom-Left (Expands on Hover) */}
      {settings.showPrivacyReportOnStart && (
        <div className="glass-card privacy-mini-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={18} color="var(--shield-green)" style={{ flexShrink: 0 }} />
            <span style={{ fontSize: 12.5, fontWeight: 700, whiteSpace: 'nowrap' }}>
              Privacy • {privacyStats.totalTrackersBlocked} Blocked
            </span>
          </div>
          <div className="privacy-mini-details">
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: topDomains.length > 0 ? 6 : 0 }}>
              {privacyStats.totalTrackersBlocked} trackers prevented • {privacyStats.httpsUpgrades} HTTPS upgrades
            </div>
            {topDomains.length > 0 && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {topDomains.map(([domain, count]) => (
                  <span
                    key={domain}
                    style={{
                      fontSize: 11,
                      padding: '3px 8px',
                      borderRadius: 999,
                      background: 'var(--bg-hover)'
                    }}
                  >
                    {domain} ({count})
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab Overview Button on Bottom-Right */}
      <button
        type="button"
        className="glass-card"
        onClick={onOpenTabOverview}
        style={{
          position: 'fixed',
          bottom: 18,
          right: 24,
          padding: '8px 14px',
          borderRadius: 999,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 7,
          fontSize: 12.5,
          fontWeight: 600,
          zIndex: 12
        }}
        title="Show Tab Overview"
      >
        <LayoutGrid size={14} color="var(--accent)" />
        <span>Tab Overview ({tabCount})</span>
      </button>
    </div>
  );
};
