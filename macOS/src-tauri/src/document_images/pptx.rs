// A PowerPoint slide contains one PNG preserving the appearance of its source page.
use super::*;
use std::io::{Cursor, Read, Write};
use zip::{write::SimpleFileOptions, CompressionMethod, ZipArchive, ZipWriter};

const SHELL: &[u8] = include_bytes!("pptx_shell.pptx");
const REL_NS: &str = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

#[derive(Serialize)]
pub struct PptxResult {
    path: Option<String>,
    count: usize,
    cancelled: bool,
}

fn parse_selection(text: Option<&str>, count: usize) -> Result<Vec<usize>> {
    let Some(text) = text else {
        return Ok((0..count).collect());
    };
    let mut selected = std::collections::BTreeSet::new();
    let bad = || format!("Nhập số trang từ 1 đến {count}, ví dụ 1-5, 8.");
    let page = |s: &str| {
        s.trim()
            .parse::<usize>()
            .ok()
            .filter(|&n| n > 0 && n <= count)
    };
    for section in text.split(',') {
        let (first, last) = match section.split_once('-') {
            Some((a, b)) => (page(a).ok_or_else(bad)?, page(b).ok_or_else(bad)?),
            None => {
                let n = page(section).ok_or_else(bad)?;
                (n, n)
            }
        };
        if first > last {
            return Err(bad());
        }
        selected.extend((first..=last).map(|n| n - 1));
    }
    if selected.is_empty() {
        return Err(bad());
    }
    Ok(selected.into_iter().collect())
}

fn shell_parts(
    writer: &mut ZipWriter<&mut fs::File>,
    count: usize,
    width: u32,
    height: u32,
) -> Result<()> {
    let mut shell = ZipArchive::new(Cursor::new(SHELL)).map_err(problem)?;
    let options = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
    let mut overrides = String::from(r#"<Default Extension="png" ContentType="image/png"/>"#);
    let mut relationships = String::new();
    let mut ids = String::from("<p:sldIdLst>");
    for n in 1..=count {
        overrides += &format!(
            r#"<Override PartName="/ppt/slides/slide{n}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>"#
        );
        relationships += &format!(
            r#"<Relationship Id="rId{}" Type="{REL_NS}/slide" Target="slides/slide{n}.xml"/>"#,
            n + 6
        );
        ids += &format!(r#"<p:sldId id="{}" r:id="rId{}"/>"#, n + 255, n + 6);
    }
    ids += "</p:sldIdLst>";
    for i in 0..shell.len() {
        let mut entry = shell.by_index(i).map_err(problem)?;
        let name = entry.name().to_owned();
        writer.start_file(&name, options).map_err(problem)?;
        match name.as_str() {
            "[Content_Types].xml"
            | "ppt/presentation.xml"
            | "ppt/_rels/presentation.xml.rels"
            | "docProps/app.xml" => {
                let mut xml = String::new();
                entry.read_to_string(&mut xml).map_err(problem)?;
                xml = match name.as_str() {
                    "[Content_Types].xml" => {
                        xml.replace("</Types>", &(overrides.clone() + "</Types>"))
                    }
                    "ppt/presentation.xml" => xml.replace(
                        r#"<p:sldSz cx="9144000" cy="6858000" type="screen4x3"/>"#,
                        &format!(r#"{ids}<p:sldSz cx="{width}" cy="{height}"/>"#),
                    ),
                    "ppt/_rels/presentation.xml.rels" => xml.replace(
                        "</Relationships>",
                        &(relationships.clone() + "</Relationships>"),
                    ),
                    _ => xml
                        .replace("<Slides>0</Slides>", &format!("<Slides>{count}</Slides>"))
                        .replace("On-screen Show (4:3)", "Custom"),
                };
                writer.write_all(xml.as_bytes()).map_err(problem)?;
            }
            _ => {
                std::io::copy(&mut entry, writer).map_err(problem)?;
            }
        }
    }
    Ok(())
}

fn slide_part(
    writer: &mut ZipWriter<&mut fs::File>,
    n: usize,
    bounds: [u32; 4],
    png: &[u8],
) -> Result<()> {
    let [x, y, w, h] = bounds;
    let options = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
    let slide = format!(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="{REL_NS}" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
<p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="000000"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>
<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>
<p:pic><p:nvPicPr><p:cNvPr id="2" name="PDF page {n}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>
<p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>
<p:spPr><a:xfrm><a:off x="{x}" y="{y}"/><a:ext cx="{w}" cy="{h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>
</p:pic></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>"#
    );
    let rels = format!(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="{REL_NS}/slideLayout" Target="../slideLayouts/slideLayout7.xml"/>
<Relationship Id="rId2" Type="{REL_NS}/image" Target="../media/page{n}.png"/></Relationships>"#
    );
    writer
        .start_file(format!("ppt/slides/slide{n}.xml"), options)
        .map_err(problem)?;
    writer.write_all(slide.as_bytes()).map_err(problem)?;
    writer
        .start_file(format!("ppt/slides/_rels/slide{n}.xml.rels"), options)
        .map_err(problem)?;
    writer.write_all(rels.as_bytes()).map_err(problem)?;
    writer
        .start_file(
            format!("ppt/media/page{n}.png"),
            SimpleFileOptions::default(),
        )
        .map_err(problem)?;
    writer.write_all(png).map_err(problem)
}

fn export_pptx(
    document: &Document,
    directory: &Path,
    filename: &str,
    edge: u32,
    selection: Option<&str>,
    cancelled: &AtomicBool,
    mut progress: impl FnMut(usize, usize),
) -> Result<PptxResult> {
    if document.extension != "pdf" {
        return Err("Chọn tệp PDF.".into());
    }
    if !directory.is_absolute() || !directory.is_dir() {
        return Err("Chọn thư mục xuất hợp lệ.".into());
    }
    if ![1280, 1920, 2560].contains(&edge) {
        return Err("Chất lượng ảnh không hợp lệ.".into());
    }
    let name = filename.trim();
    let name = if name.to_lowercase().ends_with(".pptx") {
        &name[..name.len() - 5]
    } else {
        name
    };
    if name.is_empty()
        || name.len() > 200
        || name.starts_with('.')
        || name.ends_with('.')
        || name
            .chars()
            .any(|c| c.is_control() || "<>:\"/\\|?*".contains(c))
    {
        return Err("Tên PPTX không hợp lệ.".into());
    }
    let pages = document.pages.as_ref().map_err(Clone::clone)?;
    let selection = parse_selection(selection, pages.len())?;
    let first = pages
        .get(*selection.first().ok_or("PDF không có trang.")?)
        .ok_or("Không tìm thấy trang PDF.")?;
    let sizing = Sizing::LongEdge { pixels: edge };
    let canvas = sizing.content(*first)?;
    let scale = 12_192_000.0 / f64::from(canvas.width.max(canvas.height));
    let canvas_size = (
        (f64::from(canvas.width) * scale).round() as u32,
        (f64::from(canvas.height) * scale).round() as u32,
    );
    let mut temp = tempfile::NamedTempFile::new_in(directory).map_err(problem)?;
    let mut writer = ZipWriter::new(temp.as_file_mut());
    let length = selection.len();
    progress(0, length);
    shell_parts(&mut writer, length, canvas_size.0, canvas_size.1)?;
    let render = tempfile::tempdir_in(document.work.path()).map_err(problem)?;
    let prefix = render.path().join("pptx-render");
    for (i, index) in selection.into_iter().enumerate() {
        if cancelled.load(Ordering::Acquire) {
            return Ok(PptxResult {
                path: None,
                count: 0,
                cancelled: true,
            });
        }
        let size = sizing.content(pages[index])?;
        let number = (index + 1).to_string();
        let width = size.width.to_string();
        let height = size.height.to_string();
        run(
            Command::new(poppler("pdftoppm")?)
                .args([
                    "-f",
                    &number,
                    "-l",
                    &number,
                    "-singlefile",
                    "-cropbox",
                    "-png",
                    "-scale-dimension-before-rotation",
                    "-scale-to-x",
                    &width,
                    "-scale-to-y",
                    &height,
                ])
                .arg(document.pdf())
                .arg(&prefix),
            render.path(),
            "Render trang PDF",
        )?;
        let png = fs::read(prefix.with_extension("png")).map_err(problem)?;
        let (width, height) = image::ImageReader::with_format(Cursor::new(&png), ImageFormat::Png)
            .into_dimensions()
            .map_err(problem)?;
        let scale = (f64::from(canvas_size.0) / f64::from(width))
            .min(f64::from(canvas_size.1) / f64::from(height));
        let w = (f64::from(width) * scale).round() as u32;
        let h = (f64::from(height) * scale).round() as u32;
        slide_part(
            &mut writer,
            i + 1,
            [(canvas_size.0 - w) / 2, (canvas_size.1 - h) / 2, w, h],
            &png,
        )?;
        progress(i + 1, length);
    }
    writer.finish().map_err(problem)?;
    if cancelled.load(Ordering::Acquire) {
        return Ok(PptxResult {
            path: None,
            count: 0,
            cancelled: true,
        });
    }
    let mut suffix = 1;
    let path = loop {
        let target = directory.join(if suffix == 1 {
            format!("{name}.pptx")
        } else {
            format!("{name} ({suffix}).pptx")
        });
        match temp.persist_noclobber(&target) {
            Ok(_) => break target,
            Err(e) if e.error.kind() == std::io::ErrorKind::AlreadyExists => {
                temp = e.file;
                suffix += 1;
            }
            Err(e) => return Err(problem(e)),
        }
    };
    Ok(PptxResult {
        path: Some(path.to_string_lossy().into_owned()),
        count: length,
        cancelled: false,
    })
}

#[tauri::command]
pub async fn document_export_pptx(
    app: AppHandle,
    store: State<'_, DocumentStore>,
    id: u64,
    directory: String,
    filename: String,
    edge: u32,
    selection: Option<String>,
) -> Result<PptxResult> {
    let document = store.get(id)?;
    let batch = store.start_export()?;
    tauri::async_runtime::spawn_blocking(move || {
        export_pptx(
            &document,
            Path::new(&directory),
            &filename,
            edge,
            selection.as_deref(),
            &batch.cancelled,
            |completed, total| {
                let _ = app.emit(
                    "document-image-progress",
                    ExportProgress {
                        id,
                        completed,
                        total,
                    },
                );
            },
        )
    })
    .await
    .map_err(problem)?
}

#[cfg(test)]
mod checks {
    use super::*;
    #[test]
    fn range_and_export() {
        assert_eq!(
            parse_selection(Some("3, 1-2, 2"), 3).unwrap(),
            vec![0, 1, 2]
        );
        assert!(parse_selection(Some("3-2"), 3).is_err());
        let Some(source) = std::env::var_os("HS_PPTX_TEST") else {
            return;
        };
        let doc = prepare(Path::new(&source)).unwrap();
        let output = tempfile::tempdir().unwrap();
        let result = export_pptx(
            &doc,
            output.path(),
            "Test.pptx",
            1280,
            Some("1, 3"),
            &AtomicBool::new(false),
            |_, _| {},
        )
        .unwrap();
        assert_eq!(result.count, 2);
        let exported = result.path.unwrap();
        if let Some(target) = std::env::var_os("HS_PPTX_RESULT") {
            fs::copy(&exported, target).unwrap();
        }
        let result = export_pptx(
            &doc,
            output.path(),
            "Test.pptx",
            1280,
            Some("1"),
            &AtomicBool::new(false),
            |_, _| {},
        )
        .unwrap();
        assert!(result.path.unwrap().ends_with("Test (2).pptx"));
        if let Some(target) = std::env::var_os("HS_PPTX_ALL") {
            let result = export_pptx(
                &doc,
                output.path(),
                "Full deck",
                1280,
                None,
                &AtomicBool::new(false),
                |_, _| {},
            )
            .unwrap();
            assert_eq!(result.count, doc.pages.as_ref().unwrap().len());
            fs::copy(result.path.unwrap(), target).unwrap();
        }
        assert!(export_pptx(
            &doc,
            output.path(),
            "../bad",
            1280,
            None,
            &AtomicBool::new(false),
            |_, _| {}
        )
        .is_err());
    }
}
