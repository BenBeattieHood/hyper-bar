import {
  autoUpdate,
  FloatingFocusManager,
  FloatingPortal,
  useClick,
  useDismiss,
  useFloating,
  useInteractions,
  useRole,
} from '@floating-ui/react';
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  FolderClosed,
  Folders,
  FolderPlus,
  History,
  Import,
  MonitorSmartphone,
  type LucideIcon,
} from 'lucide-react';
import { Fragment, useRef, useState, type ReactNode } from 'react';
import { spaceUsesAutofolders, type BookmarkFolderOption, type BrowserTab, type Space } from '../../lib/bookmarks';
import { AUTOFOLDERS_SETTING } from '../../lib/hyperSettings';
import type { AutofoldersSetting } from '../hooks/useAutofoldersSetting';
import type { RecentlyClosedTab } from '../../lib/recentlyClosed';
import { shortcutButtonProps, type ShortcutId } from '../../lib/shortcuts';
import { tabDisplayTitle, tabDisplayUrl } from '../../lib/tabs';
import { useSidebarPortalRoot } from '../hooks/useSidebarRoot';
import { fittedMenuMiddleware } from './ContextMenu';
import { Favicon } from '@hyper/ui';

const MENU_ITEM_SELECTOR = '[role="menuitem"], [role="menuitemcheckbox"]';

interface BookmarkMenuItem {
  /** Makes the item a switch, on when true. */
  checked?: boolean;
  id: string;
  label: string;
  detail?: string;
  icon?: LucideIcon;
  sectionLabel?: string;
  visual?: ReactNode;
  onSelect: () => void;
}

interface BookmarkMenuProps {
  ariaLabel: string;
  disabled?: boolean;
  items: BookmarkMenuItem[];
  placement?: 'bottom-start' | 'bottom-end';
  triggerAriaLabel: string;
  triggerClassName: string;
  triggerContent: ReactNode;
  triggerTitle: string;
  /** Names the Settings row the trigger stands for, so Search can reveal it. */
  triggerSetting?: string;
  /** The key that opens the menu, shown in its tooltip. */
  triggerShortcut?: ShortcutId;
  /** Draws switch items as checkboxes, which stay open while they are ticked. */
  checkboxes?: boolean;
}

function BookmarkMenu({
  ariaLabel,
  checkboxes,
  disabled,
  items,
  placement = 'bottom-end',
  triggerAriaLabel,
  triggerClassName,
  triggerContent,
  triggerSetting,
  triggerShortcut,
  triggerTitle,
}: BookmarkMenuProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const portalRoot = useSidebarPortalRoot();
  const { context, floatingStyles, refs } = useFloating({
    open,
    onOpenChange: setOpen,
    placement,
    strategy: 'fixed',
    middleware: fittedMenuMiddleware(4, 4, true),
    whileElementsMounted: autoUpdate,
  });
  const click = useClick(context, { enabled: !disabled });
  const dismiss = useDismiss(context);
  const role = useRole(context, { role: 'menu' });
  const { getFloatingProps, getReferenceProps } = useInteractions([
    click,
    dismiss,
    role,
  ]);

  const run = (item: BookmarkMenuItem) => {
    if (!checkboxes || item.checked === undefined) {
      setOpen(false);
      triggerRef.current?.focus();
    }
    item.onSelect();
  };

  return (
    <>
      <button
        ref={(node) => {
          triggerRef.current = node;
          refs.setReference(node);
        }}
        type="button"
        className={triggerClassName}
        data-setting={triggerSetting}
        disabled={disabled}
        {...getReferenceProps({
          'aria-label': triggerAriaLabel,
          'aria-expanded': open,
          'aria-haspopup': 'menu',
          ...(triggerShortcut ? shortcutButtonProps(triggerShortcut, triggerTitle) : { title: triggerTitle }),
          onPointerDown(event) {
            event.stopPropagation();
          },
          onClick(event) {
            event.stopPropagation();
          },
          onKeyDown(event) {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setOpen(true);
            } else if (event.key === 'Escape' && open) {
              event.preventDefault();
              setOpen(false);
            }
          },
        })}
      >
        {triggerContent}
      </button>
      {open && (
        <FloatingPortal root={portalRoot}>
          <FloatingFocusManager context={context} initialFocus={0} modal={false}>
            <div
              ref={refs.setFloating}
              className="bookmark-menu-popover bookmark-picker-popover"
              style={floatingStyles}
              {...getFloatingProps({
                'aria-label': ariaLabel,
                onPointerDown(event) {
                  event.stopPropagation();
                },
                onPointerMove(event) {
                  const item = (event.target as Element).closest<HTMLButtonElement>(
                    MENU_ITEM_SELECTOR,
                  );
                  item?.focus({ preventScroll: true });
                },
                onKeyDown(event) {
                  const menuItems = Array.from(
                    event.currentTarget.querySelectorAll<HTMLButtonElement>(
                      MENU_ITEM_SELECTOR,
                    ),
                  );
                  const currentIndex = menuItems.indexOf(
                    document.activeElement as HTMLButtonElement,
                  );
                  if (event.key === 'Escape') {
                    event.preventDefault();
                    setOpen(false);
                    triggerRef.current?.focus();
                  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                    event.preventDefault();
                    const direction = event.key === 'ArrowDown' ? 1 : -1;
                    const nextIndex = (
                      currentIndex + direction + menuItems.length
                    ) % menuItems.length;
                    menuItems[nextIndex]?.focus();
                  } else if (event.key === 'Home' || event.key === 'End') {
                    event.preventDefault();
                    menuItems[event.key === 'Home' ? 0 : menuItems.length - 1]?.focus();
                  }
                },
              })}
            >
              {items.map((item) => {
                const Icon = item.icon;
                return (
                  <Fragment key={item.id}>
                    {item.sectionLabel && (
                      <div
                        className="bookmark-menu-separator"
                        role="separator"
                        aria-label={item.sectionLabel}
                      >
                        {item.sectionLabel}
                      </div>
                    )}
                    <button
                      type="button"
                      role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
                      aria-checked={item.checked}
                      data-menu-item-id={item.id}
                      title={item.detail ?? item.label}
                      onClick={() => run(item)}
                    >
                      {checkboxes && item.checked !== undefined ? (
                        <span className="menu-checkbox" aria-hidden="true">
                          {item.checked && <Check size={11} strokeWidth={3} />}
                        </span>
                      ) : item.visual ?? (Icon ? <Icon size={14} aria-hidden="true" /> : null)}
                      <span className="bookmark-menu-item-copy">
                        <strong>{item.label}</strong>
                        {item.detail && <small>{item.detail}</small>}
                      </span>
                      {!checkboxes && item.checked !== undefined && (
                        <span className="settings-switch" aria-hidden="true"><span /></span>
                      )}
                    </button>
                  </Fragment>
                );
              })}
            </div>
          </FloatingFocusManager>
        </FloatingPortal>
      )}
    </>
  );
}

export interface CreateAction {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  shortcut?: ShortcutId;
}

export function CreateActionGroup({
  actions,
  buttonClassName,
  disabled,
  groupLabel,
  trailingAction,
}: {
  actions: readonly CreateAction[];
  buttonClassName: string;
  disabled?: boolean;
  groupLabel: string;
  trailingAction?: ReactNode;
}) {
  return (
    <span className="create-action-group" role="group" aria-label={groupLabel}>
      {actions.map(({ icon: Icon, label, onClick, shortcut }) => (
        <button
          key={label}
          type="button"
          className={buttonClassName}
          disabled={disabled}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            onClick();
          }}
          aria-label={label}
          {...(shortcut ? shortcutButtonProps(shortcut, label) : { title: label })}
        >
          <Icon size={14} aria-hidden="true" />
        </button>
      ))}
      {trailingAction}
    </span>
  );
}

export function BookmarkCreateActions({
  bookmarkLabel = 'Bookmark current tab',
  folderLabel = 'Create folder',
  folderFirst = false,
  folderShortcut,
  onAddCurrentTab,
  onCreateFolder,
  showFolder = true,
  ...group
}: {
  bookmarkLabel?: string;
  buttonClassName: string;
  disabled?: boolean;
  folderLabel?: string;
  folderFirst?: boolean;
  /** Header buttons show the keys that do the same. */
  folderShortcut?: ShortcutId;
  groupLabel: string;
  onAddCurrentTab?: () => void;
  onCreateFolder: () => void;
  showFolder?: boolean;
  trailingAction?: ReactNode;
}) {
  const actions: CreateAction[] = [
    ...(onAddCurrentTab ? [{ icon: BookmarkPlus, label: bookmarkLabel, onClick: onAddCurrentTab }] : []),
    ...(showFolder ? [{ icon: FolderPlus, label: folderLabel, onClick: onCreateFolder, shortcut: folderShortcut }] : []),
  ];
  return <CreateActionGroup actions={folderFirst ? actions.reverse() : actions} {...group} />;
}

export interface RecentTabsMenuContent {
  closedTabs: readonly RecentlyClosedTab[];
  onRestore: (sessionId: string) => void;
  onSelect: (tab: BrowserTab) => void;
  onToggleOtherSessions: () => void;
  showOtherSessions: boolean;
  tabs: BrowserTab[];
}

export function RecentTabsMenu({
  buttonClassName,
  closedTabs,
  onRestore,
  onSelect,
  onToggleOtherSessions,
  showOtherSessions,
  tabs,
}: RecentTabsMenuContent & { buttonClassName: string }) {
  return (
    <BookmarkMenu
      ariaLabel="Recent tabs"
      items={[
        {
          checked: showOtherSessions,
          icon: MonitorSmartphone,
          id: 'other-sessions',
          label: 'Show tabs from other sessions',
          onSelect: onToggleOtherSessions,
        },
        ...tabs.flatMap((tab, index) => tab.id === undefined ? [] : [{
          id: String(tab.id),
          label: tabDisplayTitle(tab),
          ...(index === 0 ? { sectionLabel: 'Recent tabs' } : {}),
          visual: (
            <Favicon
              loading={tab.status === 'loading'}
              sourceUrl={tab.favIconUrl}
              title={tabDisplayTitle(tab)}
              url={tabDisplayUrl(tab)}
            />
          ),
          onSelect: () => onSelect(tab),
        }]),
        ...closedTabs.map((tab, index) => ({
          id: `closed:${tab.sessionId}`,
          label: tab.title,
          ...(index === 0 ? { sectionLabel: 'Recently closed' } : {}),
          visual: <Favicon sourceUrl={tab.favIconUrl} title={tab.title} url={tab.url} />,
          onSelect: () => onRestore(tab.sessionId),
        })),
      ]}
      triggerAriaLabel="Show recent tabs"
      triggerClassName={buttonClassName}
      triggerContent={<History size={14} aria-hidden="true" />}
      triggerShortcut="recentTabs"
      triggerTitle="Recent tabs"
    />
  );
}

export function BookmarkImportMenu({
  disabled,
  folders,
  onImport,
  variant,
}: {
  disabled?: boolean;
  folders: BookmarkFolderOption[];
  onImport: (folderId: string) => void;
  variant: 'empty' | 'settings';
}) {
  const settings = variant === 'settings';
  return (
    <BookmarkMenu
      ariaLabel="Choose a browser bookmark folder to import"
      disabled={disabled || folders.length === 0}
      placement={settings ? 'bottom-start' : 'bottom-end'}
      triggerAriaLabel="Import bookmarks from another browser folder"
      triggerClassName={settings ? 'settings-toggle-row' : 'empty-tree-action'}
      triggerTitle={folders.length > 0
        ? 'Import bookmarks from another browser folder'
        : 'No other browser bookmark folders are available'}
      triggerContent={settings ? (
        <>
          <span className="settings-row-icon"><Import size={17} aria-hidden="true" /></span>
          <span>
            <strong>Import bookmarks</strong>
            <small>Copy another browser bookmark folder into Hyper</small>
          </span>
          <span className="settings-access-remove" aria-hidden="true">Choose</span>
        </>
      ) : (
        <>
          <Import size={15} aria-hidden="true" />
          <span className="empty-tree-action-label">Import bookmarks</span>
        </>
      )}
      items={folders.map((folder) => ({
        id: folder.id,
        label: folder.title,
        detail: folder.path === folder.title ? undefined : folder.path,
        icon: FolderClosed,
        onSelect: () => onImport(folder.id),
      }))}
    />
  );
}

/** Says how many of the spaces group their tabs by domain. */
function autofoldersSummary(spaces: readonly Space[], newSpaces: boolean) {
  const on = spaces.filter((space) => spaceUsesAutofolders(space, { autofolders: newSpaces })).length;
  if (spaces.length === 0) return newSpaces ? 'On for new spaces' : 'Off for new spaces';
  if (on === spaces.length) return spaces.length === 1 ? 'On in your space' : 'On in every space';
  if (on === 0) return spaces.length === 1 ? 'Off in your space' : 'Off in every space';
  return `On in ${on} of ${spaces.length} spaces`;
}

/**
 * Settings' Autofolders row: a menu with a checkbox per space, and one for
 * spaces made from now on, which stays open while they are ticked.
 */
export function AutofoldersMenu({ setting, spaces }: { setting: AutofoldersSetting; spaces: readonly Space[] }) {
  return (
    <BookmarkMenu
      ariaLabel="Spaces that use autofolders"
      checkboxes
      placement="bottom-start"
      triggerAriaLabel={`${AUTOFOLDERS_SETTING.title}: ${autofoldersSummary(spaces, setting.newSpaces)}`}
      triggerClassName="settings-toggle-row settings-menu-row"
      triggerSetting="autofolders"
      triggerTitle="Choose the spaces that group tabs by domain"
      triggerContent={(
        <>
          <span className="settings-row-icon"><Folders size={17} aria-hidden="true" /></span>
          <span>
            <strong>{AUTOFOLDERS_SETTING.title}</strong>
            <small>{autofoldersSummary(spaces, setting.newSpaces)}</small>
          </span>
          <span className="settings-menu-chevron" aria-hidden="true"><ChevronDown size={15} /></span>
        </>
      )}
      items={[
        ...spaces.map((space) => {
          const checked = spaceUsesAutofolders(space, { autofolders: setting.newSpaces });
          return {
            checked,
            id: space.id,
            label: space.title,
            onSelect: () => void setting.set(space.id, !checked),
          };
        }),
        {
          checked: setting.newSpaces,
          detail: 'Spaces you make from now on',
          id: 'new-space',
          label: '[New space]',
          onSelect: () => void setting.set(undefined, !setting.newSpaces),
          sectionLabel: spaces.length > 0 ? 'New spaces' : undefined,
        },
      ]}
    />
  );
}
