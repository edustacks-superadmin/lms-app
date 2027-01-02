mod offline_vault;

use tauri::{Manager, Url};
use tauri_plugin_shell::ShellExt;
use tauri_plugin_updater::UpdaterExt;

const INTERNAL_HOSTS: &[&str] = &[
    "maheshiesacademy.edustacks.co.in",
    "edustacks.co.in",
    "localhost",
    "127.0.0.1",
    "accounts.google.com",
    "supabase.co",
    "razorpay.com",
];

fn is_internal_url(url: &Url) -> bool {
    if url.scheme() == "tauri" || url.scheme() == "about" {
        return true;
    }
    if let Some(host) = url.host_str() {
        let h = host.to_lowercase();
        return INTERNAL_HOSTS
            .iter()
            .any(|pat| h == *pat || h.ends_with(&format!(".{pat}")));
    }
    false
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            offline_vault::index_pyqs,
            offline_vault::search_pyqs_offline,
            offline_vault::encrypt_enote_bytes,
            offline_vault::decrypt_enote_bytes,
            offline_vault::watermark_pdf_bytes,
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                if let Ok(updater) = handle.updater() {
                    if let Ok(Some(update)) = updater.check().await {
                        let _ = update.download_and_install(|_, _| {}, || {}).await;
                    }
                }
            });
            Ok(())
        })
        .on_page_load(|window, payload| {
            let url = payload.url();
            if !is_internal_url(url) {
                let _ = window.app_handle().shell().open(url.as_str(), None);
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running Mahesh IES Academy Tauri application");
}
