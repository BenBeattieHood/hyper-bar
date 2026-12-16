import { AppWindow, Component, CopyX, FileSearch, Logs, MessageSquareLock, PanelLeft, type LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { AutofoldersMenu, BookmarkImportMenu } from './BookmarkMenu';
import { BookmarkImportPrompt, type BookmarkImportDestination } from './BookmarkImportPrompt';
import { SettingsSlider } from './SettingsSlider';
import type { BookmarkFolderOption, Space } from '../../lib/bookmarks';
import { DEDUPLICATION_SETTING, MESSAGE_TIMING_SETTING, SETTING_SWITCHES, type SettingSwitchKey } from '../../lib/hyperSettings';
import { DEDUPLICATION_LEVELS } from '../../lib/preferences';
import { DEDUPLICATION_DETAILS, DEDUPLICATION_LABELS } from '../hooks/useDeduplicationSetting';
import type { PreferenceSetting } from '../hooks/usePreferenceSetting';
import type { SettingsPreferences } from '../hooks/useSettingsPreferences';

interface SettingsViewProps extends SettingsPreferences {
  importFolders: BookmarkFolderOption[];
  importDestinations: BookmarkImportDestination[];
  bookmarkActionsDisabled: boolean;
  onImportFolder: (folderId: string, destinationRootId: string) => void;
  spaces: readonly Space[];
}

function SettingsSection({ children, id, title }: { children: ReactNode; id: string; title: string }) {
  return (
    <section className="settings-section" aria-labelledby={`${id}-settings-title`}>
      <div className="settings-section-heading">
        <h2 id={`${id}-settings-title`}>{title}</h2>
      </div>
      {children}
    </section>
  );
}

/** A switch showing a preference, off limits while a change to it is under way. */
function SettingsSwitch({
  icon: Icon,
  id,
  setting,
}: {
  icon: LucideIcon;
  id: SettingSwitchKey;
  setting: PreferenceSetting;
}) {
  const { detail, title } = SETTING_SWITCHES[id];
  return (
    <button
      type="button"
      className="settings-toggle-row"
      data-setting={id}
      role="switch"
      aria-checked={setting.enabled}
      disabled={setting.isPending}
      onClick={() => void setting.toggle()}
    >
      <span className="settings-row-icon"><Icon size={17} aria-hidden="true" /></span>
      <span>
        <strong>{title}</strong>
        <small>{detail}</small>
      </span>
      <span className="settings-switch" aria-hidden="true"><span /></span>
    </button>
  );
}

export function SettingsView(props: SettingsViewProps) {
  const { bookmarkActionsDisabled, deduplicationSetting, importFolders, timedMessageSetting } = props;
  const [importSourceId, setImportSourceId] = useState<string>();
  const importSource = importFolders.find((folder) => folder.id === importSourceId);

  return (
    <main className="settings-page workspace-scroll" aria-labelledby="settings-title">
      <SettingsSection id="search" title="Search">
        <SettingsSwitch
          icon={FileSearch}
          id="pageTextSearch"
          setting={props.contentSearch}
        />
      </SettingsSection>

      <SettingsSection id="favourite" title="Favourites/Recent">
        <SettingsSwitch
          icon={Component}
          id="groupFavouritesByDomain"
          setting={props.favouriteGrouping}
        />
      </SettingsSection>

      <SettingsSection id="tab" title="Tabs/Bookmarks">
        <div className="settings-control-list">
          <SettingsSwitch
            icon={Logs}
            id="combineTabsAndBookmarks"
            setting={props.combineTabsAndBookmarks}
          />
          <AutofoldersMenu setting={props.tabFolders} spaces={props.spaces} />
          <div className="settings-slider-row has-stop-labels" data-setting="deduplication">
            <span className="settings-row-icon"><CopyX size={17} aria-hidden="true" /></span>
            <span>
              <strong><label htmlFor="deduplication-level">{DEDUPLICATION_SETTING.title}</label></strong>
              <small>{DEDUPLICATION_DETAILS[deduplicationSetting.level]}</small>
            </span>
            <SettingsSlider
              id="deduplication-level"
              inputProps={deduplicationSetting.inputProps}
              labels={DEDUPLICATION_LEVELS.map((level) => DEDUPLICATION_LABELS[level])}
            />
          </div>
          <SettingsSwitch
            icon={AppWindow}
            id="syncTabStripOrder"
            setting={props.tabStripOrder}
          />
          <BookmarkImportMenu
            disabled={bookmarkActionsDisabled}
            folders={importFolders}
            onImport={setImportSourceId}
            variant="settings"
          />
        </div>
        {importSource && !bookmarkActionsDisabled && (
          <BookmarkImportPrompt
            destinations={props.importDestinations}
            folder={importSource}
            onClose={() => setImportSourceId(undefined)}
            onImport={(destinationRootId) => props.onImportFolder(importSource.id, destinationRootId)}
          />
        )}
      </SettingsSection>

      <SettingsSection id="system" title="System">
        <div className="settings-control-list">
          <SettingsSwitch
            icon={PanelLeft}
            id="inPageSidebar"
            setting={props.inPageSidebarSetting}
          />
          <div className="settings-slider-row" data-setting="timedMessageSeconds">
            <span className="settings-row-icon"><MessageSquareLock size={17} aria-hidden="true" /></span>
            <span>
              <strong><label htmlFor="timed-message-seconds">{MESSAGE_TIMING_SETTING.title}</label></strong>
              <small>{MESSAGE_TIMING_SETTING.detail}</small>
            </span>
            <output className="settings-slider-value" htmlFor="timed-message-seconds">
              {timedMessageSetting.seconds}s
            </output>
            <SettingsSlider
              id="timed-message-seconds"
              inputProps={timedMessageSetting.inputProps}
              labels={['Fast', 'Relaxed']}
            />
          </div>
        </div>
      </SettingsSection>
    </main>
  );
}
