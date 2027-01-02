use aes_gcm::{
    aead::{Aead, KeyInit},
    Aes256Gcm, Nonce,
};
use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use lopdf::{
    content::{Content, Operation},
    dictionary, Document, Object, Stream,
};
use rand::RngCore;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::path::PathBuf;
use tantivy::collector::TopDocs;
use tantivy::query::QueryParser;
use tantivy::schema::{Field, Schema, Value, STORED, TEXT};
use tantivy::{doc, Index, ReloadPolicy};
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PyqDoc {
    pub id: String,
    pub question: String,
    pub subject: String,
    pub exam: String,
    pub answer: String,
}

fn pyq_index_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app_data_dir: {e}"))?
        .join("pyq_tantivy_index");
    std::fs::create_dir_all(&dir).map_err(|e| format!("Failed to create index dir: {e}"))?;
    Ok(dir)
}

fn build_pyq_schema() -> (Schema, Field, Field, Field, Field, Field) {
    let mut builder = Schema::builder();
    let id = builder.add_text_field("id", TEXT | STORED);
    let question = builder.add_text_field("question", TEXT | STORED);
    let subject = builder.add_text_field("subject", TEXT | STORED);
    let exam = builder.add_text_field("exam", TEXT | STORED);
    let answer = builder.add_text_field("answer", STORED);
    (builder.build(), id, question, subject, exam, answer)
}

#[tauri::command]
pub fn index_pyqs(app: AppHandle, pyqs: Vec<PyqDoc>) -> Result<usize, String> {
    let dir = pyq_index_dir(&app)?;
    let (schema, f_id, f_q, f_sub, f_exam, f_ans) = build_pyq_schema();
    let index = Index::create_in_dir(&dir, schema)
        .or_else(|_| Index::open_in_dir(&dir))
        .map_err(|e| format!("Tantivy index error: {e}"))?;

    let mut writer = index
        .writer(25_000_000)
        .map_err(|e| format!("Tantivy writer error: {e}"))?;
    writer
        .delete_all_documents()
        .map_err(|e| format!("Tantivy clear error: {e}"))?;

    let count = pyqs.len();
    for item in pyqs {
        writer
            .add_document(doc!(
                f_id => item.id,
                f_q => item.question,
                f_sub => item.subject,
                f_exam => item.exam,
                f_ans => item.answer,
            ))
            .map_err(|e| format!("Tantivy add_document error: {e}"))?;
    }
    writer
        .commit()
        .map_err(|e| format!("Tantivy commit error: {e}"))?;
    Ok(count)
}

#[tauri::command]
pub fn search_pyqs_offline(
    app: AppHandle,
    query: String,
    limit: Option<usize>,
) -> Result<Vec<PyqDoc>, String> {
    let q_trimmed = query.trim();
    if q_trimmed.is_empty() {
        return Ok(Vec::new());
    }
    let dir = pyq_index_dir(&app)?;
    if !dir.join("meta.json").exists() {
        return Ok(Vec::new());
    }

    let (_, f_id, f_q, f_sub, f_exam, f_ans) = build_pyq_schema();
    let index = Index::open_in_dir(&dir).map_err(|e| format!("Open index failed: {e}"))?;
    let reader = index
        .reader_builder()
        .reload_policy(ReloadPolicy::OnCommitWithDelay)
        .try_into()
        .map_err(|e| format!("Reader error: {e}"))?;
    let searcher = reader.searcher();

    let parser = QueryParser::for_index(&index, vec![f_q, f_sub, f_exam]);
    let parsed_query = parser
        .parse_query(q_trimmed)
        .map_err(|e| format!("Query parse error: {e}"))?;

    let top_docs = searcher
        .search(&parsed_query, &TopDocs::with_limit(limit.unwrap_or(20).min(100)))
        .map_err(|e| format!("Search error: {e}"))?;

    let mut results = Vec::with_capacity(top_docs.len());
    for (_score, doc_addr) in top_docs {
        let retrieved: tantivy::TantivyDocument = searcher
            .doc(doc_addr)
            .map_err(|e| format!("Doc fetch error: {e}"))?;
        let get_str = |f: Field| -> String {
            retrieved
                .get_first(f)
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string()
        };
        results.push(PyqDoc {
            id: get_str(f_id),
            question: get_str(f_q),
            subject: get_str(f_sub),
            exam: get_str(f_exam),
            answer: get_str(f_ans),
        });
    }
    Ok(results)
}

fn derive_aes_key(passphrase: &str) -> [u8; 32] {
    let mut hasher = Sha256::new();
    hasher.update(passphrase.as_bytes());
    hasher.finalize().into()
}

#[tauri::command]
pub fn encrypt_enote_bytes(plaintext: Vec<u8>, passphrase: String) -> Result<String, String> {
    let key = derive_aes_key(&passphrase);
    let cipher = Aes256Gcm::new_from_slice(&key).map_err(|e| format!("Cipher init error: {e}"))?;
    let mut nonce_bytes = [0u8; 12];
    rand::thread_rng().fill_bytes(&mut nonce_bytes);
    let nonce = Nonce::from_slice(&nonce_bytes);
    let ciphertext = cipher
        .encrypt(nonce, plaintext.as_ref())
        .map_err(|e| format!("Encryption error: {e}"))?;

    let mut combined = Vec::with_capacity(12 + ciphertext.len());
    combined.extend_from_slice(&nonce_bytes);
    combined.extend_from_slice(&ciphertext);
    Ok(B64.encode(combined))
}

#[tauri::command]
pub fn decrypt_enote_bytes(encoded: String, passphrase: String) -> Result<Vec<u8>, String> {
    let raw = B64
        .decode(encoded.trim())
        .map_err(|e| format!("Base64 decode error: {e}"))?;
    if raw.len() < 13 {
        return Err("Encrypted payload is too short".to_string());
    }
    let (nonce_bytes, ciphertext) = raw.split_at(12);
    let key = derive_aes_key(&passphrase);
    let cipher = Aes256Gcm::new_from_slice(&key).map_err(|e| format!("Cipher init error: {e}"))?;
    let nonce = Nonce::from_slice(nonce_bytes);
    cipher
        .decrypt(nonce, ciphertext)
        .map_err(|_| "Decryption failed: invalid key or tampered data".to_string())
}

#[tauri::command]
pub fn watermark_pdf_bytes(pdf_bytes: Vec<u8>, watermark_text: String) -> Result<Vec<u8>, String> {
    let mut doc =
        Document::load_mem(&pdf_bytes).map_err(|e| format!("Failed to parse PDF: {e}"))?;
    let wm_label = format!("Mahesh IES Academy | {}", watermark_text.trim());

    // Register a simple Type1 Helvetica font for watermark overlay
    let font_id = doc.add_object(dictionary! {
        "Type" => "Font",
        "Subtype" => "Type1",
        "BaseFont" => "Helvetica",
    });

    let page_ids: Vec<_> = doc.get_pages().into_values().collect();
    for page_id in page_ids {
        // Attach font F_WM to page resources if possible
        if let Ok(page_dict) = doc.get_object_mut(page_id).and_then(Object::as_dict_mut) {
            if let Ok(res_obj) = page_dict.get_mut(b"Resources") {
                if let Ok(res_dict) = res_obj.as_dict_mut() {
                    if let Ok(fonts_obj) = res_dict.get_mut(b"Font") {
                        if let Ok(fonts_dict) = fonts_obj.as_dict_mut() {
                            fonts_dict.set("F_WM", font_id);
                        }
                    } else {
                        res_dict.set("Font", dictionary! { "F_WM" => font_id });
                    }
                }
            }
        }

        let ops = vec![
            Operation::new("q", vec![]),
            Operation::new("BT", vec![]),
            Operation::new("rg", vec![0.55.into(), 0.55.into(), 0.55.into()]),
            Operation::new("Tf", vec!["F_WM".into(), 10.into()]),
            Operation::new("Td", vec![28.into(), 14.into()]),
            Operation::new("Tj", vec![Object::string_literal(wm_label.clone())]),
            Operation::new("ET", vec![]),
            Operation::new("Q", vec![]),
        ];
        let content_bytes = Content { operations: ops }
            .encode()
            .map_err(|e| format!("Watermark encode error: {e}"))?;
        let wm_stream_id = doc.add_object(Stream::new(dictionary! {}, content_bytes));
        let _ = doc.add_to_page_content(page_id, wm_stream_id);
    }

    let mut out = Vec::new();
    doc.save_to(&mut out)
        .map_err(|e| format!("Failed to save watermarked PDF: {e}"))?;
    Ok(out)
}
