'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useHomeSettings } from '../context/HomeSettingsContext';
import { useInstitute } from '../context/InstituteContext';
import { useProducts } from '../context/ProductContext';
import { ArrowRight, ShoppingCart, Star } from 'lucide-react';
import { supabase } from '../supabaseClient';
import BannerCarousel from '../components/BannerCarousel';
import TestimonialsSection from '../components/TestimonialsSection';
import LiveStats from '../components/LiveStats';
import PartnerLogos from '../components/PartnerLogos';
import { HomePageStructuredData } from '../components/StructuredData';
import CallToAction from '../components/CallToAction';

const HomePage = () => {
    const router = useRouter();
    const { settings, loading: settingsLoading } = useHomeSettings();
    const { institute, loading: instituteLoading } = useInstitute();
    const { products, fetchProducts, loading: productsLoading } = useProducts();
    const [banners, setBanners] = useState([]);
    const [bannersLoading, setBannersLoading] = useState(true);

    useEffect(() => {
        fetchProducts();
    }, []);

    useEffect(() => {
        if (instituteLoading) return;
        if (!institute?.id) {
            setBanners([]);
            setBannersLoading(false);
            return;
        }
        fetchBanners();
    }, [institute?.id, instituteLoading]);

    const fetchBanners = async () => {
        try {
            setBannersLoading(true);
            const { data, error } = await supabase
                .from('banner_ads')
                .select('*')
                .eq('institute_id', institute.id)
                .eq('status', 'Active')
                .order('created_at', { ascending: false });

            if (error) throw error;
            setBanners(data || []);
        } catch (error) {
            console.error('Error fetching banners:', error);
            setBanners([]);
        } finally {
            setBannersLoading(false);
        }
    };

    const handleEnrollClick = (productId) => {
        router.push(`/login?redirect=/student/store/product/${productId}`);
    };

    const displayProducts = useMemo(() => {
        return settings?.show_products
            ? products.slice(0, settings?.products_to_display || 6)
            : [];
    }, [settings, products]);

    if (settingsLoading || bannersLoading) {
        return (
            <div className="flex justify-center items-center h-screen bg-white">
                <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-600"></div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
            {/* Structured Data for SEO */}
            <HomePageStructuredData />



            {/* Live Stats Section */}
            {settings?.show_live_stats && settings?.live_stats_config?.stats && (
                <LiveStats stats={settings.live_stats_config.stats} />
            )}

            {/* Banners Carousel (if active) */}
            {
                banners.length > 0 && (
                    <div className="py-4 bg-slate-50">
                        <BannerCarousel banners={banners} />
                    </div>
                )
            }

            {/* Testimonials Section */}
            <TestimonialsSection />

            {/* Partner Logos */}
            <PartnerLogos />

            {/* Products Section */}
            {
                settings?.show_products && (
                    <section id="products" className="py-12 px-6 bg-slate-50">
                        <div className="max-w-7xl mx-auto">
                            <div className="text-center mb-10">
                                <span className="text-blue-600 font-bold tracking-wider uppercase text-sm bg-blue-50 px-3 py-1 rounded-full mb-4 inline-block border border-blue-100">Featured Content</span>
                                <h2 className="text-4xl md:text-5xl font-bold text-slate-900 mb-4 tracking-tight">
                                    Our Popular Courses
                                </h2>
                                <p className="text-lg text-slate-500 max-w-2xl mx-auto">
                                    Explore our highest-rated courses designed to help you master new skills and advance your career.
                                </p>
                            </div>

                            {productsLoading ? (
                                <div className="text-center py-20">
                                    <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-600 mx-auto mb-4"></div>
                                    <p className="text-slate-500 font-medium">Loading courses...</p>
                                </div>
                            ) : displayProducts.length === 0 ? (
                                <div className="text-center py-20 bg-white rounded-3xl border border-gray-100 shadow-sm max-w-2xl mx-auto">
                                    <div className="w-20 h-20 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-6 text-slate-400">
                                        <ShoppingCart size={32} />
                                    </div>
                                    <h3 className="text-xl font-bold text-slate-800 mb-2">No Courses Found</h3>
                                    <p className="text-slate-500">Check back later for new content.</p>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
                                    {displayProducts.map((product) => (
                                        <div
                                            key={product.id}
                                            onClick={() => handleEnrollClick(product.id)}
                                            className="bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-2xl hover:-translate-y-2 transition-all duration-300 border border-gray-100 group cursor-pointer flex flex-col h-full"
                                        >
                                            {/* Product Image */}
                                            <div className="relative aspect-video overflow-hidden bg-slate-100">
                                                {product.image ? (
                                                    <img
                                                        src={product.image}
                                                        alt={product.title}
                                                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                                                    />
                                                ) : (
                                                    <div className="w-full h-full flex items-center justify-center text-slate-300 bg-slate-50">
                                                        <ShoppingCart size={48} strokeWidth={1.5} />
                                                    </div>
                                                )}
                                                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-end p-6">
                                                    <span className="text-white font-bold flex items-center gap-2">View Details <ArrowRight size={16} /></span>
                                                </div>
                                            </div>

                                            {/* Product Content */}
                                            <div className="p-6 flex-1 flex flex-col">

                                                <h3 className="text-xl font-bold mb-3 text-slate-900 leading-snug group-hover:text-blue-600 transition-colors">
                                                    {product.title}
                                                </h3>
                                                {product.short_description && (
                                                    <p className="text-sm text-slate-500 mb-6 line-clamp-2 leading-relaxed">
                                                        {product.short_description}
                                                    </p>
                                                )}

                                                {/* Price and Action */}
                                                <div className="mt-auto flex items-center justify-between pt-6 border-t border-gray-100">
                                                    <div className="flex flex-col">
                                                        {product.strikethrough_price && (
                                                            <span className="text-xs text-slate-400 line-through font-medium">
                                                                ₹{product.strikethrough_price}
                                                            </span>
                                                        )}
                                                        <span className="text-2xl font-extrabold text-slate-900 tracking-tight">
                                                            {product.price > 0 ? `₹${product.price}` : 'Free'}
                                                        </span>
                                                    </div>
                                                    <button
                                                        className="py-2.5 px-5 bg-slate-900 group-hover:bg-blue-600 text-white rounded-xl font-bold text-sm transition-all shadow-md group-hover:shadow-blue-500/30"
                                                    >
                                                        Enroll Now
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {/* View All Button */}
                            {displayProducts.length > 0 && (
                                <div className="text-center mt-10">
                                    <button
                                        onClick={() => router.push('/login')}
                                        className="py-4 px-10 text-base font-bold text-slate-600 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 hover:text-blue-600 hover:border-blue-200 transition-all shadow-sm hover:shadow-md inline-flex items-center gap-2"
                                    >
                                        Login to View All Courses <ArrowRight size={18} />
                                    </button>
                                </div>
                            )}
                        </div>
                    </section>
                )
            }

            {/* Call to Action Section */}
            <CallToAction />
        </div >
    );
};

export default HomePage;
