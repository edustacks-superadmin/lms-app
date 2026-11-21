import dynamic from 'next/dynamic';
import React, { useMemo, useState, useRef, useEffect, useCallback } from 'react';
import 'react-quill-new/dist/quill.snow.css';
import 'katex/dist/katex.min.css';
import katex from 'katex';
import { FileText, Code, Eye, Sparkles, ChevronDown, Check, X, Wand2, Calculator, BookOpen, Undo2, ScanText, Upload, Image as ImageIcon } from 'lucide-react';
import MathText from './MathText';
import { toVisualEditorHtml, fromVisualEditorHtml } from '../lib/editorQuestionHtml';

// Make katex available globally for Quill
if (typeof window !== 'undefined') {
    window.katex = katex;
}

// Dynamic import for ReactQuill and Quill registration
const ReactQuill = dynamic(async () => {
    const { default: RQ } = await import('react-quill-new');

    // Customize Quill to allow more HTML tags and attributes
    if (RQ && RQ.Quill) {
        const Quill = RQ.Quill;
        const Parchment = Quill.import('parchment');
        // Register structural tags as blocks
        const Block = Quill.import('blots/block');
        const Inline = Quill.import('blots/inline');

        if (Parchment?.Attributor && Parchment?.Scope) {
            const QClassAttributor = new Parchment.Attributor('qclass', 'data-qclass', {
                scope: Parchment.Scope.BLOCK
            });
            Quill.register('attributors/attribute/qclass', QClassAttributor, true);
            Quill.register('formats/qclass', QClassAttributor, true);

            const QInlineAttributor = new Parchment.Attributor('qinline', 'data-qinline', {
                scope: Parchment.Scope.INLINE
            });
            Quill.register('attributors/attribute/qinline', QInlineAttributor, true);
            Quill.register('formats/qinline', QInlineAttributor, true);
        }

        const tags = ['div', 'section', 'article', 'header', 'footer', 'nav', 'aside', 'main', 'figure', 'figcaption'];
        tags.forEach(tag => {
            class CustomBlock extends Block { }
            CustomBlock.blotName = tag;
            CustomBlock.tagName = tag;
            Quill.register(CustomBlock, true);
        });

        const inlineTags = ['span', 'i', 'mark'];
        inlineTags.forEach(tag => {
            class CustomInline extends Inline { }
            CustomInline.blotName = tag;
            CustomInline.tagName = tag;
            Quill.register(CustomInline, true);
        });
    }

    return ({ forwardedRef, ...props }) => <RQ ref={forwardedRef} {...props} />;
}, {
    ssr: false,
    loading: () => <div className="h-20 w-full bg-gray-50 animate-pulse rounded-md" />
});

// --- Math Modal Component ---
const MathModal = ({ isOpen, onClose, onSave, initialValue }) => {
    const [latex, setLatex] = useState(initialValue || '');
    const previewRef = useRef(null);

    useEffect(() => {
        setLatex(initialValue || '');
    }, [initialValue, isOpen]);

    useEffect(() => {
        if (previewRef.current) {
            try {
                katex.render(latex, previewRef.current, {
                    throwOnError: false,
                    displayMode: true
                });
            } catch (e) {
                previewRef.current.innerHTML = '<span style="color:red">Invalid LaTeX</span>';
            }
        }
    }, [latex, isOpen]);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50">
            <div className="bg-white p-6 rounded-lg w-[500px] max-w-[90%] shadow-xl">
                <h3 className="m-0 mb-4 text-lg font-semibold">Mathematics in TeX</h3>

                <h4 className="text-sm mb-2 text-gray-600">Write your TeX here</h4>
                <textarea
                    value={latex}
                    onChange={(e) => setLatex(e.target.value)}
                    rows={4}
                    className="w-full p-2.5 border border-gray-300 rounded font-mono text-sm focus:outline-none focus:border-blue-500"
                    autoFocus
                />

                <div className="mt-4 min-h-[60px] p-2.5 bg-gray-50 rounded text-center">
                    <div ref={previewRef} />
                </div>

                <div className="flex justify-end gap-2.5 mt-5">
                    <button
                        onClick={onClose}
                        type="button"
                        className="py-2 px-4 border border-gray-300 bg-white rounded cursor-pointer hover:bg-gray-50"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={() => onSave(latex)}
                        type="button"
                        className="py-2 px-4 border-none bg-green-700 text-white rounded font-medium cursor-pointer hover:bg-green-800"
                    >
                        OK
                    </button>
                </div>
            </div>
        </div>
    );
};

const TOOLBAR_CONFIG = [
    [{ 'header': [1, 2, 3, false] }],
    [{ 'font': [] }],
    ['bold', 'italic', 'underline', 'strike'],
    [{ 'color': [] }, { 'background': [] }],
    [{ 'script': 'sub' }, { 'script': 'super' }],
    [{ 'list': 'ordered' }, { 'list': 'bullet' }],
    [{ 'align': [] }],
    ['link', 'image', 'formula'],
    ['clean']
];

const RichTextEditor = ({ value, onChange, placeholder, height = '120px', formatQuestion = false, enableAiMagic = true }) => {
    const [viewMode, setViewMode] = useState('visual');
    const quillRef = useRef(null);
    const lastEmittedRef = useRef(null);
    const [modalOpen, setModalOpen] = useState(false);
    const [currentLatex, setCurrentLatex] = useState('');
    const [editRange, setEditRange] = useState(null);

    // AI Magic Formatting States
    const [aiLoading, setAiLoading] = useState(false);
    const [previewModalOpen, setPreviewModalOpen] = useState(false);
    const [aiFormattedResult, setAiFormattedResult] = useState('');
    const [aiSummary, setAiSummary] = useState('');
    const [previousValue, setPreviousValue] = useState(null);
    const [showUndoBanner, setShowUndoBanner] = useState(false);
    const [bannerMessage, setBannerMessage] = useState('Formatted with AI Magic!');
    const [showDropdown, setShowDropdown] = useState(false);
    const dropdownRef = useRef(null);

    // Image to LaTeX OCR States
    const [ocrLoading, setOcrLoading] = useState(false);
    const [ocrModalOpen, setOcrModalOpen] = useState(false);
    const [customImageUrl, setCustomImageUrl] = useState('');
    const fileInputRef = useRef(null);

    const handleImageToLatex = async () => {
        const currentHtml = (value || '').trim();
        const hasImage = /<img\b/i.test(currentHtml);

        if (!hasImage) {
            setCustomImageUrl('');
            setOcrModalOpen(true);
            return;
        }

        setOcrLoading(true);
        setShowDropdown(false);
        try {
            const res = await fetch('/api/admin/questions/image-to-latex', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ html: currentHtml })
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.error || 'Failed to convert image');

            if (data.html) {
                setPreviousValue(currentHtml);
                const visualHtml = toVisualEditorHtml(data.html);
                const quill = quillRef.current?.getEditor();
                if (quill) {
                    quill.clipboard.dangerouslyPasteHTML(visualHtml);
                }
                onChange(data.html);
                setBannerMessage(data.message || 'Converted image to LaTeX math!');
                setShowUndoBanner(true);
            }
        } catch (err) {
            console.error('Image to LaTeX error:', err);
            alert(err.message || 'Image to LaTeX transcription failed.');
        } finally {
            setOcrLoading(false);
        }
    };

    const handleUploadImageForLatex = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async () => {
            const base64Data = reader.result;
            setOcrLoading(true);
            setOcrModalOpen(false);

            try {
                const res = await fetch('/api/admin/questions/image-to-latex', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ imageBase64: base64Data })
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Failed to transcribe uploaded image');

                if (data.inline_latex || data.latex) {
                    const latexStr = data.inline_latex || `\\(${data.latex}\\)`;
                    const currentHtml = value || '';
                    setPreviousValue(currentHtml);
                    const newContent = currentHtml ? `${currentHtml} ${latexStr}` : latexStr;
                    const visualHtml = toVisualEditorHtml(newContent);
                    const quill = quillRef.current?.getEditor();
                    if (quill) {
                        quill.clipboard.dangerouslyPasteHTML(visualHtml);
                    }
                    onChange(newContent);
                    setBannerMessage('Transcribed image to LaTeX math!');
                    setShowUndoBanner(true);
                }
            } catch (err) {
                console.error('Upload OCR error:', err);
                alert(err.message || 'Failed to transcribe image.');
            } finally {
                setOcrLoading(false);
                if (fileInputRef.current) fileInputRef.current.value = '';
            }
        };
        reader.readAsDataURL(file);
    };

    const handleCustomUrlTranscribe = async () => {
        if (!customImageUrl.trim()) {
            alert('Please enter an image URL');
            return;
        }

        setOcrLoading(true);
        setOcrModalOpen(false);
        try {
            const res = await fetch('/api/admin/questions/image-to-latex', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ imageUrl: customImageUrl.trim() })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to transcribe image URL');

            if (data.inline_latex || data.latex) {
                const latexStr = data.inline_latex || `\\(${data.latex}\\)`;
                const currentHtml = value || '';
                setPreviousValue(currentHtml);
                const newContent = currentHtml ? `${currentHtml} ${latexStr}` : latexStr;
                const visualHtml = toVisualEditorHtml(newContent);
                const quill = quillRef.current?.getEditor();
                if (quill) {
                    quill.clipboard.dangerouslyPasteHTML(visualHtml);
                }
                onChange(newContent);
                setBannerMessage('Transcribed image to LaTeX math!');
                setShowUndoBanner(true);
            }
        } catch (err) {
            console.error('URL OCR error:', err);
            alert(err.message || 'Failed to transcribe image URL.');
        } finally {
            setOcrLoading(false);
        }
    };

    // Close AI Dropdown on outside click
    useEffect(() => {
        const handleOutsideClick = (e) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
                setShowDropdown(false);
            }
        };
        if (showDropdown) {
            document.addEventListener('mousedown', handleOutsideClick);
        }
        return () => {
            document.removeEventListener('mousedown', handleOutsideClick);
        };
    }, [showDropdown]);

    const handleAiFormat = async (mode = 'auto') => {
        const currentText = (value || '').trim();
        const stripped = currentText.replace(/<[^>]*>/g, '').trim();
        if (!stripped) {
            alert('Please enter or paste some text/formulas in the editor first before using AI Magic.');
            return;
        }

        setAiLoading(true);
        setShowDropdown(false);

        try {
            const res = await fetch('/api/admin/ai/format-editor-text', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    text: currentText,
                    mode,
                    context: formatQuestion ? 'question' : 'explanation'
                })
            });

            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || 'Failed to format with AI');
            }

            if (data.formattedHtml) {
                setAiFormattedResult(data.formattedHtml);
                setAiSummary(data.summary || 'Formatted with KaTeX LaTeX');
                setPreviewModalOpen(true);
            }
        } catch (err) {
            console.error('AI Magic Format error:', err);
            alert(err.message || 'AI formatting failed. Please try again.');
        } finally {
            setAiLoading(false);
        }
    };

    const applyAiFormat = () => {
        if (!aiFormattedResult) return;
        setPreviousValue(value || '');
        setBannerMessage('Formatted with AI Magic!');
        setShowUndoBanner(true);

        const visualHtml = toVisualEditorHtml(aiFormattedResult);
        const quill = quillRef.current?.getEditor();
        if (quill) {
            quill.clipboard.dangerouslyPasteHTML(visualHtml);
        }
        if (onChange) {
            onChange(aiFormattedResult);
        }
        setPreviewModalOpen(false);
        setTimeout(() => setShowUndoBanner(false), 15000);
    };

    const handleUndo = () => {
        if (previousValue !== null) {
            const revertHtml = toVisualEditorHtml(previousValue);
            const quill = quillRef.current?.getEditor();
            if (quill) {
                quill.clipboard.dangerouslyPasteHTML(revertHtml);
            }
            if (onChange) {
                onChange(previousValue);
            }
            setShowUndoBanner(false);
            setPreviousValue(null);
        }
    };

    const visualValue = useMemo(() => {
        const raw = value || '';
        if (lastEmittedRef.current && raw === lastEmittedRef.current.canonical) {
            return lastEmittedRef.current.visual;
        }
        return toVisualEditorHtml(raw);
    }, [value]);

    const emitVisualChange = useCallback((visualHtml) => {
        if (!onChange) return;
        const canonical = fromVisualEditorHtml(visualHtml);
        lastEmittedRef.current = { canonical, visual: visualHtml };
        onChange(canonical);
    }, [onChange]);

    // Synchronize external value changes (e.g. batch OCR conversion or reset) into Quill visual editor
    useEffect(() => {
        const raw = value || '';
        if (lastEmittedRef.current && lastEmittedRef.current.canonical === raw) {
            return;
        }
        const quill = quillRef.current?.getEditor();
        if (quill) {
            const currentEditorHtml = fromVisualEditorHtml(quill.root.innerHTML);
            if (raw !== currentEditorHtml) {
                const visualHtml = toVisualEditorHtml(raw);
                lastEmittedRef.current = { canonical: raw, visual: visualHtml };
                quill.clipboard.dangerouslyPasteHTML(visualHtml);
            }
        }
    }, [value]);

    const saveFormula = (latex) => {
        const quill = quillRef.current?.getEditor();
        if (!quill || !editRange) return;

        if (editRange.length > 0) {
            quill.deleteText(editRange.index, editRange.length, 'user');
        }

        quill.insertEmbed(editRange.index, 'formula', latex, 'user');
        quill.setSelection(editRange.index + 1);
        emitVisualChange(quill.getSemanticHTML ? quill.getSemanticHTML() : quill.root.innerHTML);
        setModalOpen(false);
    };

    const modules = useMemo(() => ({
        toolbar: {
            container: TOOLBAR_CONFIG,
        },
        clipboard: {
            matchVisual: false
        }
    }), []);

    // Formula & Toolbar Handler Logic
    useEffect(() => {
        let root = null;
        let handler = null;

        const timer = setTimeout(() => {
            const quill = quillRef.current?.getEditor();
            if (!quill) return;

            // 1. Attach Formula Handler
            const toolbar = quill.getModule('toolbar');
            if (toolbar && !toolbar._formulaHandlerAttached) {
                toolbar.addHandler('formula', () => {
                    const range = quill.getSelection(true);
                    setCurrentLatex('');
                    setEditRange(range);
                    setModalOpen(true);
                });
                toolbar._formulaHandlerAttached = true;
            }

            // Normalize pasted HTML containing <thead>/<th> or .q-* classes
            const clipboard = quill.getModule('clipboard');
            if (clipboard && !clipboard._qTablePatched) {
                const origOnPaste = clipboard.onPaste.bind(clipboard);
                clipboard.onPaste = (range, data) => {
                    if (data?.html && (/<(?:thead|th)\b/i.test(data.html) || /\bq-[a-z0-9-]+/i.test(data.html))) {
                        return origOnPaste(range, { ...data, html: toVisualEditorHtml(data.html) });
                    }
                    return origOnPaste(range, data);
                };
                clipboard._qTablePatched = true;
            }

            // 2. Click Listener for Formulas
            handler = (e) => {
                const formulaNode = e.target.closest('.ql-formula');
                if (formulaNode) {
                    e.preventDefault();
                    e.stopPropagation();

                    const latex = formulaNode.getAttribute('data-value');
                    const blot = quill.scroll.find(formulaNode);
                    if (blot) {
                        const index = quill.getIndex(blot);
                        setCurrentLatex(latex || '');
                        setEditRange({ index: index, length: 1 });
                        setModalOpen(true);
                    }
                }
            };

            root = quill.root;
            root.addEventListener('click', handler);
        }, 800);

        return () => {
            clearTimeout(timer);
            if (root && handler) {
                root.removeEventListener('click', handler);
            }
        };
    }, []);

    return (
        <div
            className="h-auto flex flex-col rich-text-editor-wrapper border border-gray-200 rounded-lg overflow-hidden bg-white shadow-sm"
            style={{ '--editor-min-height': height }}
        >
            {/* Mode Toggle & AI Magic Header */}
            <div className="bg-slate-50 border-b border-gray-200 px-2.5 py-1.5 flex justify-between items-center gap-2">
                <div className="flex bg-slate-200/50 p-0.5 rounded-lg gap-1">
                    {[
                        { id: 'visual', label: 'Visual', icon: <Eye size={12} /> },
                        { id: 'source', label: 'HTML', icon: <Code size={12} /> },
                        { id: 'preview', label: 'Preview', icon: <FileText size={12} /> }
                    ].map((mode) => (
                        <button
                            key={mode.id}
                            type="button"
                            onClick={() => setViewMode(mode.id)}
                            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer
                                ${viewMode === mode.id ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/80'}
                            `}
                        >
                            {mode.icon}
                            <span>{mode.label}</span>
                        </button>
                    ))}
                </div>

                <div className="flex items-center gap-1.5">
                    {/* Image to LaTeX Button */}
                    <button
                        type="button"
                        disabled={ocrLoading || aiLoading}
                        onClick={handleImageToLatex}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold rounded-lg shadow-sm border border-emerald-300 bg-gradient-to-r from-emerald-50 to-teal-50 hover:from-emerald-100 hover:to-teal-100 text-emerald-800 transition-all cursor-pointer active:scale-95 disabled:opacity-60"
                        title="Convert formula, equation, or text images in this editor to LaTeX format"
                    >
                        {ocrLoading ? (
                            <>
                                <div className="w-3.5 h-3.5 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
                                <span className="text-[11px] font-semibold text-emerald-700">Converting Image...</span>
                            </>
                        ) : (
                            <>
                                <ScanText size={13} className="text-emerald-700" />
                                <span className="text-[11px] font-bold text-emerald-800">Img ➔ LaTeX</span>
                            </>
                        )}
                    </button>

                    {/* AI Magic Format Tool */}
                    {enableAiMagic && (
                        <div className="relative flex items-center" ref={dropdownRef}>
                        <div className="inline-flex items-center rounded-lg shadow-sm border border-purple-200/90 bg-gradient-to-r from-purple-50 via-indigo-50 to-purple-50 hover:from-purple-100/80 hover:to-indigo-100/80 transition-all overflow-hidden">
                            <button
                                type="button"
                                disabled={aiLoading}
                                onClick={() => handleAiFormat('auto')}
                                className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold text-purple-700 active:scale-95 transition-all disabled:opacity-60 cursor-pointer"
                                title="Click to format raw text and equations with AI"
                            >
                                {aiLoading ? (
                                    <>
                                        <div className="w-3.5 h-3.5 border-2 border-purple-600 border-t-transparent rounded-full animate-spin" />
                                        <span className="text-[11px] font-semibold text-purple-600">Formatting...</span>
                                    </>
                                ) : (
                                    <>
                                        <Sparkles size={13} className="text-purple-600 fill-purple-100" />
                                        <span className="text-[11px] bg-gradient-to-r from-purple-700 to-indigo-700 bg-clip-text text-transparent">AI Magic</span>
                                    </>
                                )}
                            </button>
                            <button
                                type="button"
                                disabled={aiLoading}
                                onClick={() => setShowDropdown(prev => !prev)}
                                className="px-1.5 py-1 text-purple-700 border-l border-purple-200 hover:bg-purple-200/50 transition-colors disabled:opacity-60 cursor-pointer"
                                title="Choose AI Formatting Style"
                            >
                                <ChevronDown size={12} />
                            </button>
                        </div>

                        {/* Dropdown Menu */}
                        {showDropdown && (
                            <div className="absolute right-0 top-full mt-1.5 w-64 bg-white rounded-xl shadow-xl border border-gray-100 p-1.5 z-50 animate-in fade-in zoom-in-95 duration-150">
                                <div className="px-2.5 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                                    AI Formatting Style
                                </div>
                                <button
                                    type="button"
                                    onClick={() => handleAiFormat('auto')}
                                    className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-purple-50 transition-colors flex items-start gap-2.5 group cursor-pointer"
                                >
                                    <div className="p-1 rounded-md bg-purple-100 text-purple-700 group-hover:bg-purple-600 group-hover:text-white transition-colors mt-0.5">
                                        <Sparkles size={13} />
                                    </div>
                                    <div>
                                        <div className="text-xs font-bold text-slate-800">Smart Auto-Format</div>
                                        <div className="text-[10px] text-slate-500 leading-tight mt-0.5">
                                            LaTeX formulas & clean layout
                                        </div>
                                    </div>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleAiFormat('step_by_step')}
                                    className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-blue-50 transition-colors flex items-start gap-2.5 group cursor-pointer"
                                >
                                    <div className="p-1 rounded-md bg-blue-100 text-blue-700 group-hover:bg-blue-600 group-hover:text-white transition-colors mt-0.5">
                                        <Calculator size={13} />
                                    </div>
                                    <div>
                                        <div className="text-xs font-bold text-slate-800">Step-by-Step Solution</div>
                                        <div className="text-[10px] text-slate-500 leading-tight mt-0.5">
                                            Formula, Given Data, Steps, Result
                                        </div>
                                    </div>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleAiFormat('structured_concept')}
                                    className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-emerald-50 transition-colors flex items-start gap-2.5 group cursor-pointer"
                                >
                                    <div className="p-1 rounded-md bg-emerald-100 text-emerald-700 group-hover:bg-emerald-600 group-hover:text-white transition-colors mt-0.5">
                                        <BookOpen size={13} />
                                    </div>
                                    <div>
                                        <div className="text-xs font-bold text-slate-800">Structured Concept</div>
                                        <div className="text-[10px] text-slate-500 leading-tight mt-0.5">
                                            Clear bullet points & theory principles
                                        </div>
                                    </div>
                                </button>
                                <button
                                    type="button"
                                    onClick={handleImageToLatex}
                                    className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-emerald-50 transition-colors flex items-start gap-2.5 group cursor-pointer border-t border-gray-100"
                                >
                                    <div className="p-1 rounded-md bg-teal-100 text-teal-700 group-hover:bg-teal-600 group-hover:text-white transition-colors mt-0.5">
                                        <ScanText size={13} />
                                    </div>
                                    <div>
                                        <div className="text-xs font-bold text-slate-800 group-hover:text-teal-700">Convert Image to LaTeX</div>
                                        <div className="text-[10px] text-slate-500 leading-tight mt-0.5">
                                            Transcribe formulas & diagrams to clean math
                                        </div>
                                    </div>
                                </button>
                            </div>
                        )}
                    </div>
                )}
                </div>
            </div>

            {/* Undo Revert Banner */}
            {showUndoBanner && (
                <div className="bg-purple-50 border-b border-purple-100 px-3 py-1.5 flex items-center justify-between text-xs animate-in slide-in-from-top-1">
                    <div className="flex items-center gap-1.5 text-purple-800 font-medium">
                        <Sparkles size={13} className="text-purple-600" />
                        <span>{bannerMessage}</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={handleUndo}
                            className="text-purple-700 hover:text-purple-900 font-bold underline cursor-pointer flex items-center gap-1"
                        >
                            <Undo2 size={11} /> Undo
                        </button>
                        <button
                            type="button"
                            onClick={() => setShowUndoBanner(false)}
                            className="text-slate-400 hover:text-slate-600 text-xs px-1 cursor-pointer"
                        >
                            ✕
                        </button>
                    </div>
                </div>
            )}

            <div
                className="editor-content-area flex-1 flex flex-col bg-white"
                style={{ minHeight: height }}
            >
                {/* Visual Editor */}
                {viewMode === 'visual' && (
                    <div className="quill-container-wrapper flex-1 flex flex-col animate-in fade-in duration-300">
                        <ReactQuill
                            forwardedRef={quillRef}
                            theme="snow"
                            value={visualValue}
                            onChange={(content, delta, source) => {
                                if (source === 'user') {
                                    emitVisualChange(content);
                                }
                            }}
                            modules={modules}
                            placeholder={placeholder}
                        />
                    </div>
                )}

                {/* Source Mode */}
                {viewMode === 'source' && (
                    <div
                        className="source-editor-wrapper animate-in fade-in duration-300"
                        style={{ height: height.endsWith('px') && parseInt(height) < 120 ? '120px' : height }}
                    >
                        <textarea
                            value={value || ''}
                            onChange={(e) => onChange(e.target.value)}
                            className="w-full h-full p-3 font-mono text-[12px] leading-relaxed focus:outline-none bg-slate-900 text-blue-100 selection:bg-blue-500/30 border-none resize-none"
                            placeholder="Write or paste your custom HTML here..."
                            spellCheck={false}
                        />
                    </div>
                )}

                {/* Preview Mode */}
                {viewMode === 'preview' && (
                    <div
                        className="preview-mode-wrapper p-3 bg-white overflow-auto animate-in slide-in-from-bottom-2 duration-300"
                        style={{ minHeight: height, maxHeight: '360px' }}
                    >
                        {value ? (
                            <div className="prose prose-sm max-w-none prose-headings:text-gray-900 prose-a:text-blue-600 text-sm">
                                <MathText formatQuestion={formatQuestion}>{value}</MathText>
                            </div>
                        ) : (
                            <p className="text-slate-400 italic text-sm">No content to preview</p>
                        )}
                    </div>
                )}
            </div>

            {/* AI Magic Preview & Compare Modal */}
            {previewModalOpen && (
                <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
                    <div className="bg-white rounded-2xl w-[900px] max-w-full max-h-[90vh] shadow-2xl flex flex-col overflow-hidden border border-purple-100">
                        {/* Modal Header */}
                        <div className="px-5 py-3.5 bg-gradient-to-r from-purple-50 via-indigo-50 to-blue-50 border-b border-purple-100 flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-lg bg-purple-600 text-white flex items-center justify-center shadow-md shadow-purple-600/30">
                                    <Sparkles size={16} />
                                </div>
                                <div>
                                    <h3 className="text-sm font-bold text-slate-800 m-0">AI Magic Formatting Preview</h3>
                                    <p className="text-[11px] text-purple-700 m-0 font-medium">
                                        {aiSummary || 'KaTeX LaTeX formulas & clean layout applied'}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setPreviewModalOpen(false)}
                                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/50 transition-colors cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {/* Modal Body: Comparison */}
                        <div className="flex-1 overflow-y-auto p-5">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {/* Before / Original */}
                                <div className="flex flex-col">
                                    <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                                        <span className="w-2 h-2 rounded-full bg-slate-400" />
                                        Original Content
                                    </div>
                                    <div className="flex-1 p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 font-mono overflow-auto max-h-[380px] whitespace-pre-wrap leading-relaxed">
                                        {value || '(Empty)'}
                                    </div>
                                </div>

                                {/* After / Formatted */}
                                <div className="flex flex-col">
                                    <div className="text-[11px] font-bold text-purple-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                                        <span className="w-2 h-2 rounded-full bg-purple-600 animate-pulse" />
                                        Formatted Preview (Live KaTeX)
                                    </div>
                                    <div className="flex-1 p-4 bg-purple-50/20 border-2 border-purple-200 rounded-xl overflow-auto max-h-[380px] text-slate-800 leading-relaxed shadow-xs">
                                        <div className="prose prose-sm max-w-none prose-headings:text-slate-900 text-xs">
                                            <MathText formatQuestion={formatQuestion}>{aiFormattedResult}</MathText>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Modal Footer */}
                        <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                            <p className="text-[11px] text-slate-500 m-0">
                                Review the live rendered KaTeX output before applying. You can undo anytime.
                            </p>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setPreviewModalOpen(false)}
                                    className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
                                >
                                    Discard
                                </button>
                                <button
                                    type="button"
                                    onClick={applyAiFormat}
                                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white text-xs font-bold shadow-md shadow-purple-600/25 flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                                >
                                    <Check size={14} />
                                    Apply to Editor
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Image to LaTeX Modal (when editor doesn't have an inline image) */}
            {ocrModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-200">
                    <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 max-w-md w-full overflow-hidden animate-in zoom-in-95 duration-150">
                        <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-gradient-to-r from-emerald-50 to-teal-50">
                            <div className="flex items-center gap-2">
                                <div className="p-1.5 rounded-lg bg-emerald-100 text-emerald-700">
                                    <ScanText size={16} />
                                </div>
                                <h3 className="text-sm font-bold text-slate-800 m-0">Convert Image to LaTeX</h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setOcrModalOpen(false)}
                                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        <div className="p-5 space-y-4">
                            <p className="text-xs text-slate-600 m-0 leading-relaxed">
                                No image tag was detected in the editor. You can upload an image from your device or paste a formula image URL to transcribe it into LaTeX math.
                            </p>

                            {/* Option 1: File Upload */}
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                                    Upload Image from Device
                                </label>
                                <input
                                    type="file"
                                    ref={fileInputRef}
                                    accept="image/*"
                                    onChange={handleUploadImageForLatex}
                                    className="hidden"
                                />
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/50 hover:bg-emerald-50 text-emerald-800 text-xs font-bold transition-all cursor-pointer"
                                >
                                    <Upload size={14} className="text-emerald-600" />
                                    <span>Choose Image File (PNG, JPG, WebP)</span>
                                </button>
                            </div>

                            <div className="relative flex items-center justify-center">
                                <div className="border-t border-gray-200 w-full" />
                                <span className="bg-white px-2 text-[10px] uppercase font-bold text-slate-400 absolute">OR</span>
                            </div>

                            {/* Option 2: Image URL */}
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                                    Paste Image URL
                                </label>
                                <div className="flex gap-2">
                                    <input
                                        type="url"
                                        placeholder="https://example.com/formula.png"
                                        value={customImageUrl}
                                        onChange={(e) => setCustomImageUrl(e.target.value)}
                                        className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                                    />
                                    <button
                                        type="button"
                                        disabled={!customImageUrl.trim()}
                                        onClick={handleCustomUrlTranscribe}
                                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition-all cursor-pointer disabled:opacity-50"
                                    >
                                        Convert
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className="p-3 bg-gray-50 border-t border-gray-100 flex justify-end">
                            <button
                                type="button"
                                onClick={() => setOcrModalOpen(false)}
                                className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-800 rounded-lg cursor-pointer"
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <MathModal
                isOpen={modalOpen}
                onClose={() => setModalOpen(false)}
                onSave={saveFormula}
                initialValue={currentLatex}
            />

            <style jsx global>{`
                .rich-text-editor-wrapper .quill {
                    display: flex;
                    flex-direction: column;
                    height: 100%;
                }
                .rich-text-editor-wrapper .ql-toolbar.ql-snow {
                    border: none;
                    border-bottom: 1px solid #f1f5f9;
                    background: #f8fafc;
                    padding: 3px 6px;
                }
                .rich-text-editor-wrapper .ql-toolbar.ql-snow .ql-formats {
                    margin-right: 6px;
                    margin-bottom: 2px;
                }
                .rich-text-editor-wrapper .ql-toolbar.ql-snow button {
                    padding: 2px 4px;
                    width: 24px;
                    height: 24px;
                }
                .rich-text-editor-wrapper .ql-container.ql-snow {
                    border: none;
                    flex: 1;
                    min-height: var(--editor-min-height, 80px);
                    font-size: 14.5px;
                }
                .rich-text-editor-wrapper .ql-editor {
                    min-height: var(--editor-min-height, 80px);
                    padding: 8px 12px;
                    line-height: 1.5;
                }
                .ql-formula {
                    cursor: pointer;
                    background: #f1f5f9;
                    border-radius: 4px;
                    padding: 2px 4px;
                    transition: background-color 0.2s;
                }
                .ql-formula:hover {
                    background-color: #e2e8f0;
                }
                /* Prevent selecting inside the formula */
                .ql-formula * {
                    user-select: none !important;
                    pointer-events: none;
                }

                .source-editor-wrapper textarea {
                    scrollbar-width: thin;
                    scrollbar-color: #475569 #0f172a;
                }
                .source-editor-wrapper textarea::-webkit-scrollbar {
                    width: 6px;
                }
                .source-editor-wrapper textarea::-webkit-scrollbar-track {
                    background: #0f172a;
                }
                .source-editor-wrapper textarea::-webkit-scrollbar-thumb {
                    background-color: #475569;
                    border-radius: 20px;
                    border: 1px solid #0f172a;
                }
            `}</style>
        </div>
    );
};

export default RichTextEditor;
