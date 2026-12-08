export interface PdfConversionResult {
    imageUrl: string;
    file: File | null;
    error?: string;
}

let pdfjsLib: any = null;
let isLoading = false;
let loadPromise: Promise<any> | null = null;

async function loadPdfJs(): Promise<any> {
    if (pdfjsLib) return pdfjsLib;
    if (loadPromise) return loadPromise;

    isLoading = true;
    loadPromise = import("pdfjs-dist")
        .then((lib) => {
            if (typeof window !== "undefined") {
                // Ensure worker URL is an absolute same-origin URL matching the installed pdfjs-dist
                const workerUrl = new URL("/pdf.worker.min.mjs", window.location.origin).toString();
                lib.GlobalWorkerOptions.workerSrc = workerUrl;
            }
            pdfjsLib = lib;
            isLoading = false;
            return lib;
        })
        .catch((err) => {
            isLoading = false;
            loadPromise = null;
            console.error("Failed to load PDF.js library:", err);
            throw new Error(`Failed to load PDF.js library: ${err instanceof Error ? err.message : String(err)}`);
        });

    return loadPromise;
}

export async function convertPdfToImage(
    file: File
): Promise<PdfConversionResult> {
    if (!file) {
        return {
            imageUrl: "",
            file: null,
            error: "No file was provided for conversion.",
        };
    }

    if (file.size === 0) {
        return {
            imageUrl: "",
            file: null,
            error: "The uploaded file is empty (0 bytes).",
        };
    }

    try {
        const lib = await loadPdfJs();

        let arrayBuffer: ArrayBuffer;
        try {
            arrayBuffer = await file.arrayBuffer();
        } catch (bufferErr) {
            console.error("Failed to read file ArrayBuffer:", bufferErr);
            return {
                imageUrl: "",
                file: null,
                error: `Failed to read file: ${bufferErr instanceof Error ? bufferErr.message : String(bufferErr)}`,
            };
        }

        let pdf: any;
        try {
            const loadingTask = lib.getDocument({
                data: new Uint8Array(arrayBuffer),
                disableRange: true,
                disableStream: true,
            });
            pdf = await loadingTask.promise;
        } catch (docErr: any) {
            console.error("PDF.js getDocument failed:", docErr);
            let message = "Invalid or corrupted PDF file.";
            if (docErr?.name === "PasswordException") {
                message = "The PDF is password protected and cannot be analyzed.";
            } else if (docErr?.name === "InvalidPDFException") {
                message = "The uploaded file is not a valid PDF document.";
            } else if (docErr?.message) {
                message = `PDF error: ${docErr.message}`;
            }
            return {
                imageUrl: "",
                file: null,
                error: message,
            };
        }

        if (!pdf || pdf.numPages < 1) {
            return {
                imageUrl: "",
                file: null,
                error: "The PDF document contains no pages.",
            };
        }

        let page: any;
        try {
            page = await pdf.getPage(1);
        } catch (pageErr) {
            console.error("Failed to load first page of PDF:", pageErr);
            return {
                imageUrl: "",
                file: null,
                error: `Failed to load PDF page 1: ${pageErr instanceof Error ? pageErr.message : String(pageErr)}`,
            };
        }

        // Target high-definition resolution without exceeding browser canvas limits
        const initialViewport = page.getViewport({ scale: 1 });
        const scale = Math.min(3, Math.max(1.5, 1800 / (initialViewport.width || 600)));
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d", { willReadFrequently: false });

        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);

        if (!context) {
            return {
                imageUrl: "",
                file: null,
                error: "Failed to initialize 2D canvas context for rendering.",
            };
        }

        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = "high";

        try {
            const renderTask = page.render({
                canvasContext: context,
                canvas: canvas,
                viewport: viewport,
            });
            await renderTask.promise;
        } catch (renderErr) {
            console.error("Failed to render PDF page onto canvas:", renderErr);
            return {
                imageUrl: "",
                file: null,
                error: `Failed to render PDF page: ${renderErr instanceof Error ? renderErr.message : String(renderErr)}`,
            };
        }

        return await new Promise<PdfConversionResult>((resolve) => {
            canvas.toBlob(
                (blob) => {
                    if (blob) {
                        const originalName = file.name.replace(/\.pdf$/i, "");
                        const imageFile = new File([blob], `${originalName}.png`, {
                            type: "image/png",
                        });

                        resolve({
                            imageUrl: URL.createObjectURL(blob),
                            file: imageFile,
                        });
                    } else {
                        console.error("canvas.toBlob returned null");
                        resolve({
                            imageUrl: "",
                            file: null,
                            error: "Failed to create image blob from rendered canvas.",
                        });
                    }
                },
                "image/png",
                0.95
            );
        });
    } catch (err) {
        console.error("Unexpected error during PDF conversion:", err);
        return {
            imageUrl: "",
            file: null,
            error: `Unexpected error during PDF conversion: ${err instanceof Error ? err.message : String(err)}`,
        };
    }
}
