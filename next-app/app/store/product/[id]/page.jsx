'use client';

import React from 'react';
import PublicProductDetail from '../../../../components/PublicProductDetail';
import SmartAppBanner from '../../../../components/SmartAppBanner';

const ProductDetailPage = ({ params }) => {
    const resolvedParams = React.use(params);
    const id = resolvedParams.id;

    return (
        <div className="min-h-screen bg-slate-50">
            <SmartAppBanner type="product" id={id} />
            <main>
                <PublicProductDetail productId={id} />
            </main>
        </div>
    );
};

export default ProductDetailPage;
