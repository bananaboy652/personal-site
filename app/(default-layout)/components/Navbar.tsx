'use client'

import { usePathname } from "next/navigation"
import { useState, useEffect, useRef } from 'react'
import Link from "next/link"
import HomeLink from "./HomeLink"
import styles from "./Navbar.module.css"

export default function Navbar(){
    const pathname = usePathname();
    const [activeSection, setActiveSection] = useState('hero');
    const [open, setOpen] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (pathname === '/') {
            const handleScroll = () => {
                const sections = document.querySelectorAll('section');
                sections.forEach(section => {
                    const top = section.offsetTop;
                    const height = section.offsetHeight;
                    const scrollPosition = window.scrollY + window.innerHeight * 0.1; // Trigger at 50% visibility
                    if (scrollPosition >= top && scrollPosition < top + height) {
                        setActiveSection(section.id);
                    }
                });
            };

            window.addEventListener('scroll', handleScroll);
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
    const sectionClass = (section: string) =>
        (isActive('/') && activeSection === section) || (section === 'project' && onProjectPage) ? styles.active : styles.inactive;
    const pageClass = (path: string) => isActive(path) ? styles.active : styles.inactive;
    const trimClass = scrolled ? `${styles.trim} ${styles.trimHidden}` : styles.trim;
    const close = () => setOpen(false);

    const currentLabel = isActive('/games')
        ? '🎮 Games'
        : isActive('/media')
        ? '🍿 Media'
        : onProjectPage || (isActive('/') && activeSection === 'project')
        ? '💻 Projects'
        : isActive('/') && activeSection === 'tools'
        ? '🛠️ Tools'
        : isActive('/') && activeSection === 'experience'
        ? '🧠 Experience'
        : '✨ About me';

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
                    onClick={() => setOpen((v) => !v)}
                >
                    <span className={styles.current}>{currentLabel}</span>
                    <span className={open ? `${styles.chevron} ${styles.chevronOpen}` : styles.chevron} aria-hidden="true">▾</span>
                </button>
                <div className={styles.links}>
                    <div className={`${styles.group} ${styles.portfolio}`}>
                        <HomeLink className={sectionClass('hero')}>
                            ✨ About me
                        </HomeLink>
                        <Link href="/#project" className={sectionClass('project')}>
                            💻 Projects
                        </Link>
                        <Link href="/#tools" className={sectionClass('tools')}>
                            🛠️ Tools
                        </Link>
                        <Link href="/#experience" className={sectionClass('experience')}>
                            🧠 Experience
                        </Link>
                        <div className={trimClass} aria-hidden="true">
                            <p className={styles.trimText}>(Boring portfolio stuff.)</p>
                        </div>
                    </div>
                    <div className={`${styles.group} ${styles.personal}`}>
                        <Link href="/games" className={pageClass('/games')}>
                            🎮 Games
                        </Link>
                        <Link href="/media" className={pageClass('/media')}>
                            🍿 Media
                        </Link>
                        <div className={trimClass} aria-hidden="true">
                            <p className={styles.trimText}>(Fun personal stuff.)</p>
                        </div>
                    </div>
                </div>
            </nav>
            {open && (
                <div id="mobile-nav-menu" className={styles.dropdown} role="menu">
                    <div className={styles.dropSection}>
                        <p className={styles.dropLabel}>(Boring portfolio stuff.)</p>
                        <div className={styles.dropGrid}>
                            <HomeLink className={`${sectionClass('hero')} ${styles.dropLink}`} onClick={close}>
                                ✨ About me
                            </HomeLink>
                            <Link href="/#project" className={`${sectionClass('project')} ${styles.dropLink}`} onClick={close}>
                                💻 Projects
                            </Link>
                            <Link href="/#tools" className={`${sectionClass('tools')} ${styles.dropLink}`} onClick={close}>
                                🛠️ Tools
                            </Link>
                            <Link href="/#experience" className={`${sectionClass('experience')} ${styles.dropLink}`} onClick={close}>
                                🧠 Experience
                            </Link>
                        </div>
                    </div>
                    <div className={`${styles.dropSection} ${styles.dropPersonal}`}>
                        <p className={styles.dropLabel}>(Fun personal stuff.)</p>
                        <div className={styles.dropGrid}>
                            <Link href="/games" className={`${pageClass('/games')} ${styles.dropLink}`} onClick={close}>
                                🎮 Games
                            </Link>
                            <Link href="/media" className={`${pageClass('/media')} ${styles.dropLink}`} onClick={close}>
                                🍿 Media
                            </Link>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
