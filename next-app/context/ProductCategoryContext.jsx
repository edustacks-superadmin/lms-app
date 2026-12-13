
import React, { createContext, useContext, useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { supabase } from '../supabaseClient';
import { useInstitute } from './InstituteContext';

const ProductCategoryContext = createContext();
export const useProductCategories = () => useContext(ProductCategoryContext);

export const ProductCategoryProvider = ({ children }) => {
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const { institute } = useInstitute();
    const pathname = usePathname();

    useEffect(() => {
        if (!institute?.id || !pathname) return;
        const needsCategories =
            pathname.startsWith('/store') ||
            pathname.startsWith('/admin/store') ||
            pathname.startsWith('/student/store') ||
            pathname.startsWith('/products') ||
            pathname.startsWith('/settings/sales');
        if (needsCategories) {
            fetchCategories();
        }
    }, [institute?.id, pathname]);

    const fetchCategories = async () => {
        if (!institute?.id) {
            setLoading(false);
            return;
        }
        setLoading(true);
        setError(null);
        try {
            // Fetch categories via API with institute filter
            const response = await fetch(`/api/admin/store/categories?instituteId=${institute.id}`);
            if (!response.ok) {
                const errData = await response.json();
                throw new Error(errData.error || 'Failed to fetch categories');
            }
            const categoriesData = await response.json();

            // Fetch all product category_ids in a single query instead of N+1 requests per category
            const { data: productRows, error: countError } = await supabase
                .from('products')
                .select('category_id')
                .eq('institute_id', institute.id);

            const countMap = new Map();
            if (!countError && Array.isArray(productRows)) {
                productRows.forEach((row) => {
                    if (row.category_id != null) {
                        countMap.set(row.category_id, (countMap.get(row.category_id) || 0) + 1);
                    }
                });
            }

            const categoriesWithCounts = categoriesData.map((category) => ({
                ...category,
                productCount: countMap.get(category.id) || 0,
            }));

            setCategories(categoriesWithCounts);
        } catch (err) {
            console.error('Error fetching categories:', err);
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const addCategory = async (categoryData) => {
        setLoading(true);
        setError(null);
        try {
            const payload = { ...categoryData, institute_id: institute?.id };

            const response = await fetch('/api/admin/store/categories', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                const errData = await response.json();
                throw new Error(errData.error || 'Failed to add category');
            }

            const newCategory = await response.json();

            // Add to local state with count 0
            setCategories(prev => [{ ...newCategory, productCount: 0 }, ...prev]);
            return { success: true, data: [newCategory] };
        } catch (err) {
            console.error('Error adding category:', err);
            setError(err.message);
            return { success: false, error: err.message };
        } finally {
            setLoading(false);
        }
    };

    const updateCategory = async (id, categoryData) => {
        if (!institute?.id) return { success: false, error: 'Institute ID missing' };

        setLoading(true);
        setError(null);
        try {
            const response = await fetch(`/api/admin/store/categories/${id}?instituteId=${institute.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(categoryData)
            });

            if (!response.ok) {
                const errData = await response.json();
                throw new Error(errData.error || 'Failed to update category');
            }

            const updatedCategory = await response.json();

            // Update local state
            setCategories(prev =>
                prev.map(cat => cat.id === id ? { ...cat, ...updatedCategory } : cat)
            );
            return { success: true, data: [updatedCategory] };
        } catch (err) {
            console.error('Error updating category:', err);
            setError(err.message);
            return { success: false, error: err.message };
        } finally {
            setLoading(false);
        }
    };

    const deleteCategory = async (id) => {
        if (!institute?.id) return { success: false, error: 'Institute ID missing' };

        setLoading(true);
        setError(null);
        try {
            const response = await fetch(`/api/admin/store/categories/${id}?instituteId=${institute.id}`, {
                method: 'DELETE'
            });

            if (!response.ok) {
                const errData = await response.json();
                throw new Error(errData.error || 'Failed to delete category');
            }

            // Remove from local state
            setCategories(prev => prev.filter(cat => cat.id !== id));
            return { success: true };
        } catch (err) {
            console.error('Error deleting category:', err);
            setError(err.message);
            return { success: false, error: err.message };
        } finally {
            setLoading(false);
        }
    };

    return (
        <ProductCategoryContext.Provider
            value={{
                categories,
                fetchCategories,
                addCategory,
                updateCategory,
                deleteCategory,
                loading,
                error
            }}
        >
            {children}
        </ProductCategoryContext.Provider>
    );
};
