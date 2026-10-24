import React, { useState, useMemo, useRef } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import { ZoomIn, ZoomOut, Maximize2, X } from 'lucide-react';

// Configure PDF.js worker - matching react-pdf's bundled version
pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@5.4.296/build/pdf.worker.min.mjs`;

const PDFViewer = ({ url, onClose }) => {
    const [numPages, setNumPages] = useState(null);
    const [scale, setScale] = useState(1.0);
    const [pageWidth, setPageWidth] = useState(null);
    const [hasAutoFitted, setHasAutoFitted] = useState(false);
    const containerRef = useRef(null);

    // Calculate High-DPI supersampling (at least 2x for crystal-clear text on Retina / 1080p+ screens)
    const dpr = useMemo(() => {
        if (typeof window === 'undefined') return 2;
        return Math.max(window.devicePixelRatio || 1, 2);
    }, []);

    // Memoize options to prevent unnecessary reloads
    const options = useMemo(() => ({
        cMapUrl: `https://unpkg.com/pdfjs-dist@5.4.296/cmaps/`,
        cMapPacked: true,
    }), []);

    function onDocumentLoadSuccess({ numPages }) {
        setNumPages(numPages);
    }

    // Auto-fit to screen width so charts and dense notes open at comfortable reading resolution
    const fitToWidth = (nativeWidth) => {
        const w = nativeWidth || pageWidth;
        if (!w) return;
        const availableWidth = containerRef.current
            ? containerRef.current.clientWidth - 40
            : (typeof window !== 'undefined' ? window.innerWidth - 60 : 1200);

        const targetWidth = Math.max(availableWidth, 600);
        const calculatedScale = Math.max(0.6, Math.min(targetWidth / w, 3.5));
        setScale(Number(calculatedScale.toFixed(2)));
    };

    const handlePageLoadSuccess = (page) => {
        if (!hasAutoFitted) {
            const nativeW = page.originalWidth || page.width;
            setPageWidth(nativeW);
            fitToWidth(nativeW);
            setHasAutoFitted(true);
        }
    };

    const zoomIn = () => setScale(prev => Math.min(Number((prev + 0.25).toFixed(2)), 4.0));
    const zoomOut = () => setScale(prev => Math.max(Number((prev - 0.25).toFixed(2)), 0.5));

    return (
        <div className="pdf-viewer-overlay">
            <div className="pdf-viewer-container" ref={containerRef}>
                <Document
                    file={url}
                    onLoadSuccess={onDocumentLoadSuccess}
                    loading={<div className="pdf-loading">Loading PDF...</div>}
                    error={<div className="pdf-error">Failed to load PDF. Please try again.</div>}
                    options={options}
                >
                    {Array.from(new Array(numPages), (el, index) => (
                        <div key={`page_${index + 1}`} className="pdf-page-wrapper">
                            <Page
                                pageNumber={index + 1}
                                scale={scale}
                                devicePixelRatio={dpr}
                                renderTextLayer={false}
                                renderAnnotationLayer={false}
                                onLoadSuccess={index === 0 ? handlePageLoadSuccess : undefined}
                                loading={<div className="pdf-loading" style={{ height: '200px' }}>Loading page...</div>}
                            />
                        </div>
                    ))}
                </Document>
            </div>

            {/* Floating Controls */}
            <div className="pdf-floating-controls">
                <div className="pdf-zoom-badge" title="Current Zoom">
                    {Math.round(scale * 100)}%
                </div>
                <button onClick={zoomIn} className="pdf-float-btn" title="Zoom In">
                    <ZoomIn size={22} />
                </button>
                <button onClick={zoomOut} className="pdf-float-btn" title="Zoom Out">
                    <ZoomOut size={22} />
                </button>
                <button onClick={() => fitToWidth()} className="pdf-float-btn" title="Fit to Screen Width">
                    <Maximize2 size={20} />
                </button>
                <button onClick={onClose} className="pdf-float-btn pdf-close-float" title="Close">
                    <X size={22} />
                </button>
            </div>
        </div>
    );
};

export default PDFViewer;
