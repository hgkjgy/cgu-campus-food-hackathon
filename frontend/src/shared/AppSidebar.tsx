import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

export type SidebarNavItem = {
  label: string;
  icon: string;
} & ({ href: string; page: string; disabled?: false } | { disabled: true });

export type SidebarNavGroup = {
  label: string;
  items: readonly SidebarNavItem[];
};

type AppSidebarProps = {
  brandHref: string;
  brandSubtitle: string;
  brandEmblem?: {
    src: string;
    alt: string;
    width: number;
    height: number;
  };
  navGroups: SidebarNavGroup[];
  activePage: string;
  footer?: ReactNode;
  account: ReactNode;
  notice?: ReactNode;
};

export function AppSidebar({
  brandHref,
  brandSubtitle,
  brandEmblem,
  navGroups,
  activePage,
  footer,
  account,
  notice,
}: AppSidebarProps) {
  return (
    <aside className="sidebar">
      <Link className="brand" href={brandHref} aria-label={brandEmblem ? `長庚大學校園餐車${brandSubtitle}首頁` : undefined}>
        {brandEmblem ? (
          <Image className="brand-emblem" {...brandEmblem} unoptimized />
        ) : (
          <>
            <span className="brand-mark" aria-hidden="true">CGU</span>
            <span><strong>校園餐車</strong><small>{brandSubtitle}</small></span>
          </>
        )}
      </Link>
      <div className="sidebar-rule" />
      <nav className="side-nav" aria-label={`${brandSubtitle}功能導覽`}>
        {navGroups.map((group) => (
          <div className="side-nav-group" key={group.label}>
            <p className="nav-label">{group.label}</p>
            {group.items.map((item) => item.disabled ? (
              <span className="side-link side-link-disabled" aria-disabled="true" key={item.label}>
                <span className="side-link-icon" aria-hidden="true">{item.icon}</span>
                <span>{item.label}</span>
                <small>開發中</small>
              </span>
            ) : (
              <Link
                className={`side-link ${activePage === item.page ? "is-active" : ""}`}
                href={item.href}
                key={item.label}
                aria-current={activePage === item.page ? "page" : undefined}
              >
                <span className="side-link-icon" aria-hidden="true">{item.icon}</span>
                <span>{item.label}</span>
                {activePage === item.page ? <span className="side-link-dot" /> : null}
              </Link>
            ))}
          </div>
        ))}
      </nav>
      <div className="sidebar-spacer" />
      {notice}
      {footer}
      {account}
    </aside>
  );
}

export function UserAvatar() {
  return (
    <span className="avatar" aria-hidden="true">
      <svg viewBox="0 0 24 24" focusable="false">
        <circle cx="12" cy="8" r="4" />
        <path d="M4 22v-2a8 6 0 0 1 16 0v2z" />
      </svg>
    </span>
  );
}
