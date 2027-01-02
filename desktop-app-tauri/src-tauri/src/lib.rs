use tauri::{Manager, Url};
use tauri_plugin_shell::ShellExt;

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
        .on_page_load(|window, payload| {
            let url = payload.url();
            if !is_internal_url(url) {
                let _ = window.app_handle().shell().open(url.as_str(), None);
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running Mahesh IES Academy Tauri application");
}
