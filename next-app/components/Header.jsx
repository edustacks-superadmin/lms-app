'use client';

import React, { useState, useEffect } from 'react';
import { Search, ShoppingCart, FileText, Users, PenTool, BarChart2, Bell, User, MessageSquare, Wrench, LogOut, BookOpen, LayoutDashboard, Menu, X, ChevronDown } from 'lucide-react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { useInstitute } from '../context/InstituteContext';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../supabaseClient';

const Header = () => {
    const { institute } = useInstitute();
    const { signOut } = useAuth();
    const router = useRouter();
    const pathname = usePathname();
    const navigate = (path) => router.push(path);
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const [isMembershipsOpen, setIsMembershipsOpen] = useState(false);
    const [isStoreOpen, setIsStoreOpen] = useState(false);
    const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
    const [mobileStoreOpen, setMobileStoreOpen] = useState(false);
    const [mobileMembershipsOpen, setMobileMembershipsOpen] = useState(false);
    const [currentUser, setCurrentUser] = useState(null);

    // Auto-close menus on route change
    useEffect(() => {
        setIsMobileNavOpen(false);
        setIsDropdownOpen(false);
    }, [pathname]);

    useEffect(() => {
        const fetchCurrentUser = async () => {
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (user && institute?.id) {
                    const { data: member } = await supabase
                        .from('members')
                        .select('*')
                        .eq('email', user.email)
                        .eq('institute_id', institute.id)
                        .single();

                    if (member) {
                        setCurrentUser({
                            name: member.display_name || 'User',
                            email: member.email,
                            photo: member.photo_url,
                            role: member.role
                        });
                    }
                }
            } catch (error) {
                console.error('Error fetching current user:', error);
            }
        };

        fetchCurrentUser();
    }, [institute?.id]);

    const handleLogout = async () => {
        await signOut();
        navigate('/login');
    };

    const getLinkClasses = (path) => {
        const isActive = pathname === path || (path !== '/admin' && pathname.startsWith(path));
        return `flex items-center gap-2 px-3 py-2 rounded-lg transition-colors text-sm font-medium ${isActive
            ? 'bg-blue-600 text-white'
            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`;
    };

    const getMobileLinkClasses = (path) => {
        const isActive = pathname === path || (path !== '/admin' && pathname.startsWith(path));
        return `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${isActive
            ? 'bg-blue-600 text-white font-semibold shadow-sm'
            : 'text-slate-700 hover:bg-slate-50'
            }`;
    };

    const isMembershipsActive = pathname.startsWith('/members') || pathname.startsWith('/batches');

    return (
        <header className="h-16 sm:h-20 bg-white border-b border-slate-200 sticky top-0 z-[100]">
            <div className="h-full w-full px-3 sm:px-6 lg:px-8 flex items-center justify-between">

                {/* Left: Mobile Nav Toggle & Logo Area */}
                <div className="flex items-center gap-2 sm:gap-3">
                    <button
                        type="button"
                        onClick={() => setIsMobileNavOpen(!isMobileNavOpen)}
                        className="lg:hidden p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                        aria-label="Toggle navigation"
                    >
                        {isMobileNavOpen ? <X size={22} /> : <Menu size={22} />}
                    </button>

                    <Link href="/" className="flex items-center gap-2 text-slate-900 no-underline">
                        {institute?.logo_url ? (
                            <img
                                src={institute.logo_url}
                                alt="Logo"
                                width={36}
                                height={36}
                                style={{ width: '36px', height: '36px' }}
                                className="w-9 h-9 object-contain shrink-0"
                            />
                        ) : institute?.name ? (
                            <div className="w-9 h-9 border-2 border-slate-800 flex items-center justify-center font-bold text-lg rounded shrink-0">
                                {institute.name.substring(0, 2).toUpperCase()}
                            </div>
                        ) : null}
                        <div className="hidden sm:flex flex-col leading-none">
                            <span className="font-black text-sm tracking-wider truncate max-w-[180px] md:max-w-none">
                                {institute?.name?.toUpperCase() || ''}
                            </span>
                            <span className="text-[8px] font-bold tracking-widest text-slate-500 truncate max-w-[180px] md:max-w-none">
                                {institute?.slogan?.toUpperCase() || ''}
                            </span>
                        </div>
                    </Link>
                </div>

                {/* Desktop Navigation (hidden below lg) */}
                <nav className="hidden lg:flex items-center gap-1 xl:gap-2">
                    <Link href="/admin" className={getLinkClasses('/admin')}>
                        <LayoutDashboard size={18} /> Dashboard
                    </Link>
                    <Link href="/courses" className={getLinkClasses('/courses')}>
                        <FileText size={18} /> Courses
                    </Link>
                    <Link href="/exams" className={getLinkClasses('/exams')}>
                        <PenTool size={18} /> Exams
                    </Link>
                    <Link href="/questions" className={getLinkClasses('/questions')}>
                        <FileText size={18} /> Questions
                    </Link>

                    <div
                        className="relative group"
                        onMouseEnter={() => setIsStoreOpen(true)}
                        onMouseLeave={() => setIsStoreOpen(false)}
                    >
                        <Link href="/admin/store" className={getLinkClasses('/admin/store')}>
                            <ShoppingCart size={18} /> Store <span className="text-[10px]">▼</span>
                        </Link>
                        {isStoreOpen && (
                            <div className="absolute top-full left-0 min-w-[200px] bg-white border border-slate-200 rounded-lg shadow-xl z-50 py-2 mt-1 animate-in fade-in zoom-in-95 duration-100">
                                <Link
                                    href="/admin/store"
                                    className="block px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition-colors"
                                >
                                    Products
                                </Link>
                                <Link
                                    href="/admin/store/coupons"
                                    className="block px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition-colors"
                                >
                                    Coupons
                                </Link>
                                <Link
                                    href="/admin/store/categories"
                                    className="block px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition-colors"
                                >
                                    Categories
                                </Link>
                            </div>
                        )}
                    </div>
                    <div
                        className="relative group"
                        onMouseEnter={() => setIsMembershipsOpen(true)}
                        onMouseLeave={() => setIsMembershipsOpen(false)}
                    >
                        <div
                            className={`flex items-center gap-2 px-3 py-2 rounded-lg transition-colors text-sm font-medium cursor-pointer ${isMembershipsActive
                                ? 'bg-blue-600 text-white'
                                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                                }`}
                        >
                            <Users size={18} /> Memberships <span className="text-[10px]">▼</span>
                        </div>

                        {isMembershipsOpen && (
                            <div className="absolute top-full left-0 min-w-[200px] bg-white border border-slate-200 rounded-lg shadow-xl z-50 py-2 mt-1 animate-in fade-in zoom-in-95 duration-100">
                                <Link href="/members" className="block px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition-colors">
                                    Members Management
                                </Link>
                                <Link href="/members/live" className="flex items-center justify-between px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition-colors">
                                    <span>Live Active Users</span>
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                        LIVE
                                    </span>
                                </Link>
                                <Link href="/members/study-planner" className="flex items-center justify-between px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition-colors">
                                    <span>Study Planner Hub</span>
                                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                        NEW
                                    </span>
                                </Link>
                                <Link href="/members/wallets" className="flex items-center justify-between px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition-colors">
                                    <span>Student Wallets</span>
                                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                        PRIZES
                                    </span>
                                </Link>
                                <Link href="/batches" className="block px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition-colors">
                                    Batch Management
                                </Link>
                                <Link href="/admin/roles" className="block px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition-colors">
                                    Roles Management
                                </Link>
                            </div>
                        )}
                    </div>
                    <Link href="/admin/posts" className={getLinkClasses('/admin/posts')}>
                        <PenTool size={18} /> Posts
                    </Link>
                </nav>

                {/* Right: User Actions */}
                <div className="flex items-center gap-2 sm:gap-4">
                    {/* Profile Dropdown Container */}
                    <div
                        className="relative"
                        onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                    >
                        <div className="flex items-center gap-2 cursor-pointer hover:bg-slate-50 p-1.5 rounded-lg transition-colors border border-transparent hover:border-slate-200">
                            <div className="w-8 h-8 rounded-md overflow-hidden bg-slate-800 flex items-center justify-center text-white font-bold text-sm shrink-0">
                                {currentUser?.photo ? (
                                    <img src={currentUser.photo} alt={currentUser.name} className="w-full h-full object-cover" />
                                ) : (
                                    currentUser?.name?.charAt(0).toUpperCase() || 'U'
                                )}
                            </div>
                            <div className="hidden sm:block">
                                <div className="font-medium text-sm text-slate-700 leading-tight">{currentUser?.name || 'User'}</div>
                                {currentUser?.role && (
                                    <div className="text-[10px] text-slate-500 capitalize leading-none mt-0.5">
                                        {currentUser.role}
                                    </div>
                                )}
                            </div>
                            <span className="text-[10px] text-slate-400">▼</span>
                        </div>

                        {/* Dropdown Menu */}
                        {isDropdownOpen && (
                            <>
                                <div className="fixed inset-0 z-40" onClick={() => setIsDropdownOpen(false)} />
                                <div className="absolute top-full right-0 mt-2 w-56 bg-white border border-slate-200 rounded-lg shadow-xl z-50 flex flex-col py-1 animate-in fade-in zoom-in-95 duration-100">
                                    <div className="px-4 py-3 border-b border-slate-100">
                                        <div className="text-xs text-slate-500">Signed in as</div>
                                        <div className="font-semibold text-sm text-slate-900 mt-0.5 truncate">{currentUser?.name || 'User'}</div>
                                        <div className="text-xs text-slate-400 mt-0.5 truncate">{currentUser?.email}</div>
                                    </div>

                                    <div className="py-1">
                                        <a href="#" className="flex items-center gap-3 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 transition-colors">
                                            <MessageSquare size={16} className="text-slate-400" /> Comments
                                        </a>
                                        <Link href="/settings/profile" className="flex items-center gap-3 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 transition-colors">
                                            <Wrench size={16} className="text-slate-400" /> Settings
                                        </Link>
                                    </div>

                                    <div className="border-t border-slate-100 py-1">
                                        <button onClick={handleLogout} className="flex items-center gap-3 px-4 py-2 text-sm text-red-600 hover:bg-red-50 w-full text-left transition-colors cursor-pointer">
                                            <LogOut size={16} /> Logout
                                        </button>
                                    </div>
                                </div>
                            </>
                        )}
                    </div>
                </div>

            </div>

            {/* Mobile Navigation Drawer */}
            {isMobileNavOpen && (
                <div className="lg:hidden border-t border-slate-200 bg-white shadow-xl animate-in slide-in-from-top-2 duration-200 max-h-[calc(100vh-64px)] overflow-y-auto">
                    <div className="p-3 space-y-1">
                        <Link
                            href="/admin"
                            onClick={() => setIsMobileNavOpen(false)}
                            className={getMobileLinkClasses('/admin')}
                        >
                            <LayoutDashboard size={18} />
                            <span>Dashboard</span>
                        </Link>
                        <Link
                            href="/courses"
                            onClick={() => setIsMobileNavOpen(false)}
                            className={getMobileLinkClasses('/courses')}
                        >
                            <FileText size={18} />
                            <span>Courses</span>
                        </Link>
                        <Link
                            href="/exams"
                            onClick={() => setIsMobileNavOpen(false)}
                            className={getMobileLinkClasses('/exams')}
                        >
                            <PenTool size={18} />
                            <span>Exams</span>
                        </Link>
                        <Link
                            href="/questions"
                            onClick={() => setIsMobileNavOpen(false)}
                            className={getMobileLinkClasses('/questions')}
                        >
                            <FileText size={18} />
                            <span>Questions</span>
                        </Link>

                        {/* Store Submenu */}
                        <div className="pt-1">
                            <button
                                type="button"
                                onClick={() => setMobileStoreOpen(!mobileStoreOpen)}
                                className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                            >
                                <div className="flex items-center gap-3">
                                    <ShoppingCart size={18} className="text-slate-500" />
                                    <span>Store</span>
                                </div>
                                <ChevronDown size={16} className={`text-slate-400 transition-transform ${mobileStoreOpen ? 'rotate-180' : ''}`} />
                            </button>
                            {mobileStoreOpen && (
                                <div className="pl-9 pr-3 py-1 space-y-1 bg-slate-50/70 rounded-lg mt-1">
                                    <Link
                                        href="/admin/store"
                                        onClick={() => setIsMobileNavOpen(false)}
                                        className="block py-2 text-xs font-medium text-slate-600 hover:text-blue-600"
                                    >
                                        Products
                                    </Link>
                                    <Link
                                        href="/admin/store/coupons"
                                        onClick={() => setIsMobileNavOpen(false)}
                                        className="block py-2 text-xs font-medium text-slate-600 hover:text-blue-600"
                                    >
                                        Coupons
                                    </Link>
                                    <Link
                                        href="/admin/store/categories"
                                        onClick={() => setIsMobileNavOpen(false)}
                                        className="block py-2 text-xs font-medium text-slate-600 hover:text-blue-600"
                                    >
                                        Categories
                                    </Link>
                                </div>
                            )}
                        </div>

                        {/* Memberships Submenu */}
                        <div className="pt-1">
                            <button
                                type="button"
                                onClick={() => setMobileMembershipsOpen(!mobileMembershipsOpen)}
                                className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                            >
                                <div className="flex items-center gap-3">
                                    <Users size={18} className="text-slate-500" />
                                    <span>Memberships</span>
                                </div>
                                <ChevronDown size={16} className={`text-slate-400 transition-transform ${mobileMembershipsOpen ? 'rotate-180' : ''}`} />
                            </button>
                            {mobileMembershipsOpen && (
                                <div className="pl-9 pr-3 py-1 space-y-1 bg-slate-50/70 rounded-lg mt-1">
                                    <Link
                                        href="/members"
                                        onClick={() => setIsMobileNavOpen(false)}
                                        className="block py-2 text-xs font-medium text-slate-600 hover:text-blue-600"
                                    >
                                        Members Management
                                    </Link>
                                    <Link
                                        href="/members/live"
                                        onClick={() => setIsMobileNavOpen(false)}
                                        className="flex items-center justify-between py-2 text-xs font-medium text-slate-600 hover:text-blue-600"
                                    >
                                        <span>Live Active Users</span>
                                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-full">LIVE</span>
                                    </Link>
                                    <Link
                                        href="/members/study-planner"
                                        onClick={() => setIsMobileNavOpen(false)}
                                        className="flex items-center justify-between py-2 text-xs font-medium text-slate-600 hover:text-blue-600"
                                    >
                                        <span>Study Planner Hub</span>
                                        <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">NEW</span>
                                    </Link>
                                    <Link
                                        href="/members/wallets"
                                        onClick={() => setIsMobileNavOpen(false)}
                                        className="flex items-center justify-between py-2 text-xs font-medium text-slate-600 hover:text-blue-600"
                                    >
                                        <span>Student Wallets</span>
                                        <span className="text-[10px] font-bold text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded">PRIZES</span>
                                    </Link>
                                    <Link
                                        href="/batches"
                                        onClick={() => setIsMobileNavOpen(false)}
                                        className="block py-2 text-xs font-medium text-slate-600 hover:text-blue-600"
                                    >
                                        Batch Management
                                    </Link>
                                    <Link
                                        href="/admin/roles"
                                        onClick={() => setIsMobileNavOpen(false)}
                                        className="block py-2 text-xs font-medium text-slate-600 hover:text-blue-600"
                                    >
                                        Roles Management
                                    </Link>
                                </div>
                            )}
                        </div>

                        <Link
                            href="/admin/posts"
                            onClick={() => setIsMobileNavOpen(false)}
                            className={getMobileLinkClasses('/admin/posts')}
                        >
                            <PenTool size={18} />
                            <span>Posts</span>
                        </Link>

                        <div className="pt-3 mt-2 border-t border-slate-100">
                            <Link
                                href="/settings/profile"
                                onClick={() => setIsMobileNavOpen(false)}
                                className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                            >
                                <Wrench size={18} className="text-slate-400" />
                                <span>Settings</span>
                            </Link>
                            <button
                                onClick={handleLogout}
                                className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50 w-full text-left transition-colors cursor-pointer"
                            >
                                <LogOut size={18} />
                                <span>Logout</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </header>
    );
};

export default Header;
