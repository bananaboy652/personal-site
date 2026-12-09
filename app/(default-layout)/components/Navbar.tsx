'use client'

import { usePathname } from "next/navigation"
import { useState, useEffect, useRef } from 'react'
import Link from "next/link"
import HomeLink, { SectionLink } from "./HomeLink"
import styles from "./Navbar.module.css"

const PORTFOLIO_ITEMS = [
    { id: 'hero', label: 'About me', href: '/' },
    { id: 'project', label: 'Projects', href: '/#project' },
    { id: 'tools', label: 'Tools', href: '/#tools' },
    { id: 'experience', label: 'Experience', href: '/#experience' },
] as const;

const PERSONAL_ITEMS = [
    { path: '/games', label: 'Games' },
    { path: '/media', label: 'Media' },
] as const;

export default function Navbar(){
    const pathname = usePathname();
    const [activeSection, setActiveSection] = useState('hero');
    const [open, setOpen] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (pathname === '/') {
            const handleScroll = () => {
                const sections = document.querySelectorAll('section');
                const scrollPosition = window.scrollY + Math.max(window.innerHeight * 0.15, 110);
                const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4;
                if (atBottom && sections.length > 0) {
                    setActiveSection(sections[sections.length - 1].id);
                    return;
                }
                sections.forEach(section => {
                    const top = section.offsetTop;
                    const height = section.offsetHeight;
                    if (scrollPosition >= top && scrollPosition < top + height) {
                        setActiveSection(section.id);
                    }
                });
            };

            handleScroll();
            window.addEventListener('scroll', handleScroll, { passive: true });
            return () => {
                window.removeEventListener('scroll', handleScroll);
            };
        }
    }, [pathname]);


    const [scrolled, setScrolled] = useState(false);

    useEffect(() => {
        const handleScroll = () => {
        if (window.scrollY > 0) {
            setScrolled(true);
        } else {
            setScrolled(false);
        }
        };

        window.addEventListener('scroll', handleScroll);

        return () => {
        window.removeEventListener('scroll', handleScroll);
        };
    }, []);

    useEffect(() => {
        setOpen(false);
    }, [pathname]);

    useEffect(() => {
        if (!open) return;
        const onPointerDown = (ev: PointerEvent) => {
            if (rootRef.current && !rootRef.current.contains(ev.target as Node)) setOpen(false);
        };
        const onKeyDown = (ev: KeyboardEvent) => {
            if (ev.key === 'Escape') setOpen(false);
        };
        window.addEventListener('pointerdown', onPointerDown);
        window.addEventListener('keydown', onKeyDown);
        return () => {
            window.removeEventListener('pointerdown', onPointerDown);
            window.removeEventListener('keydown', onKeyDown);
        };
    }, [open]);

    // Function to check if the current path matches the given path
    const isActive = (path: any) => pathname === path;

    // A home-page section link is active only while that section is on screen.
    // "Projects" is also active on any project's own page (/projects/...).
    const onProjectPage = pathname.startsWith('/projects/');
    const isSectionActive = (section: string) =>
        (isActive('/') && activeSection === section) || (section === 'project' && onProjectPage);
    const sectionClass = (section: string) => (isSectionActive(section) ? styles.active : styles.inactive);
    const pageClass = (path: string) => (isActive(path) ? styles.active : styles.inactive);
    const trimClass = scrolled ? `${styles.trim} ${styles.trimHidden}` : styles.trim;
    const close = () => setOpen(false);

    const currentLabel = isActive('/games')
        ? 'Games'
        : isActive('/media')
        ? 'Media'
        : isSectionActive('project')
        ? 'Projects'
        : isSectionActive('tools')
        ? 'Tools'
        : isSectionActive('experience')
        ? 'Experience'
        : 'About me';

    return(
        <div className={styles.main} ref={rootRef} data-world-ui="">
            <nav className={styles.nav}>
                <HomeLink className={styles.home} onClick={close}>
                    <img className={styles.logo}
                        src = "/images/logo.png"
                        alt = "Main logo"
                        width={22}
                        height={22}
                    />
                </HomeLink>
                <button
                    type="button"
                    className={styles.toggle}
                    aria-expanded={open}
                    aria-controls="mobile-nav-menu"
                    aria-label={open ? 'Close navigation menu' : 'Open navigation menu'}
                    onClick={() => setOpen((v) => !v)}
                >
                    <span className={styles.currentWrap}>
                        <span className={styles.slashActive} aria-hidden="true">/</span>
                        <span className={styles.current}>{currentLabel}</span>
                    </span>
                    <span className={open ? `${styles.toggleIcon} ${styles.toggleIconOpen}` : styles.toggleIcon} aria-hidden="true">
                        {open ? (
                            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                                <path d="M3 3L11 11M11 3L3 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                            </svg>
                        ) : (
                            <svg width="15" height="14" viewBox="0 0 15 14" fill="none">
                                <path d="M1.5 3H13.5M1.5 7H13.5M1.5 11H13.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                            </svg>
                        )}
                    </span>
                </button>
                <div className={styles.links}>
                    <div className={`${styles.group} ${styles.portfolio}`}>
                        {PORTFOLIO_ITEMS.map((item) =>
                            item.id === 'hero' ? (
                                <HomeLink key={item.id} className={sectionClass(item.id)}>
                                    <span className={styles.slash} aria-hidden="true">/</span>
                                    {item.label}
                                </HomeLink>
                            ) : (
                                <SectionLink key={item.id} section={item.id} className={sectionClass(item.id)}>
                                    <span className={styles.slash} aria-hidden="true">/</span>
                                    {item.label}
                                </SectionLink>
                            )
                        )}
                        <div className={trimClass} aria-hidden="true">
                            <p className={styles.trimText}>(Boring portfolio stuff.)</p>
                        </div>
                    </div>
                    <span className={styles.divider} aria-hidden="true" />
                    <div className={`${styles.group} ${styles.personal}`}>
                        {PERSONAL_ITEMS.map((item) => (
                            <Link key={item.path} href={item.path} className={pageClass(item.path)}>
                                <span className={styles.slash} aria-hidden="true">/</span>
                                {item.label}
                            </Link>
                        ))}
                        <div className={trimClass} aria-hidden="true">
                            <p className={styles.trimText}>(Fun personal stuff.)</p>
                        </div>
                    </div>
                </div>
            </nav>
            {open && (
                <div id="mobile-nav-menu" className={styles.dropdown} role="menu">
                    <div className={styles.dropSection}>
                        <div className={styles.dropHeader}>
                            <span className={styles.dropLabel}>(Boring portfolio stuff.)</span>
                            <span className={styles.dropRule} aria-hidden="true" />
                        </div>
                        <div className={styles.dropList}>
                            {PORTFOLIO_ITEMS.map((item) => {
                                const active = isSectionActive(item.id);
                                const cls = active ? `${styles.dropRow} ${styles.dropRowActive}` : styles.dropRow;
                                const inner = (
                                    <>
                                        <span className={active ? styles.slashActive : styles.dropSlash} aria-hidden="true">/</span>
                                        <span className={styles.dropTitle}>{item.label}</span>
                                    </>
                                );
                                return item.id === 'hero' ? (
                                    <HomeLink key={item.id} className={cls} onClick={close}>
                                        {inner}
                                    </HomeLink>
                                ) : (
                                    <SectionLink key={item.id} section={item.id} className={cls} onClick={close}>
                                        {inner}
                                    </SectionLink>
                                );
                            })}
                        </div>
                    </div>
                    <div className={`${styles.dropSection} ${styles.dropPersonal}`}>
                        <div className={styles.dropHeader}>
                            <span className={styles.dropLabel}>(Fun personal stuff.)</span>
                            <span className={styles.dropRule} aria-hidden="true" />
                        </div>
                        <div className={styles.dropList}>
                            {PERSONAL_ITEMS.map((item) => {
                                const active = isActive(item.path);
                                const cls = active ? `${styles.dropRow} ${styles.dropRowActive}` : styles.dropRow;
                                return (
                                    <Link key={item.path} href={item.path} className={cls} onClick={close}>
                                        <span className={active ? styles.slashActive : styles.dropSlash} aria-hidden="true">/</span>
                                        <span className={styles.dropTitle}>{item.label}</span>
                                    </Link>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
