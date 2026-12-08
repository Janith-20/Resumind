import {type FormEvent, useEffect, useState} from 'react'
import Navbar from "~/components/Navbar";
import FileUploader from "~/components/FileUploader";
import {usePuterStore} from "~/lib/puter";
import {useNavigate} from "react-router";
import {convertPdfToImage} from "~/lib/pdf2img";
import {extractJSON, formatError, generateUUID, sanitizeFeedback} from "~/lib/utils";
import {prepareInstructions} from "../../constants";

const Upload = () => {
    const { auth, isLoading, fs, ai, kv } = usePuterStore();
    const navigate = useNavigate();
    const [isProcessing, setIsProcessing] = useState(false);
    const [statusText, setStatusText] = useState('');
    const [file, setFile] = useState<File | null>(null);

    useEffect(() => {
        if (!isLoading && !auth.isAuthenticated) {
            navigate('/auth?next=/upload');
        }
    }, [isLoading, auth.isAuthenticated, navigate]);

    const handleFileSelect = (file: File | null) => {
        setFile(file);
    };

    const handleAnalyze = async ({
        companyName,
        jobTitle,
        jobDescription,
        file,
    }: {
        companyName: string;
        jobTitle: string;
        jobDescription: string;
        file: File;
    }) => {
        setIsProcessing(true);

        try {
            setStatusText('Uploading the file...');
            const uploadedFileRes = await fs.upload([file]);
            const uploadedFile = Array.isArray(uploadedFileRes) ? uploadedFileRes[0] : uploadedFileRes;
            const resumePath = uploadedFile?.path || (typeof uploadedFile === 'string' ? uploadedFile : '');

            if (!resumePath) {
                setIsProcessing(false);
                return setStatusText('Error: Failed to obtain cloud storage path for uploaded resume file');
            }

            setStatusText('Converting to image...');
            const imageFile = await convertPdfToImage(file);
            if (!imageFile.file) {
                console.error("PDF conversion failed:", imageFile.error);
                setIsProcessing(false);
                return setStatusText(imageFile.error ? `Error: ${imageFile.error}` : 'Error: Failed to convert PDF to image');
            }

            setStatusText('Uploading the image...');
            const uploadedImageRes = await fs.upload([imageFile.file]);
            const uploadedImage = Array.isArray(uploadedImageRes) ? uploadedImageRes[0] : uploadedImageRes;
            const imagePath = uploadedImage?.path || (typeof uploadedImage === 'string' ? uploadedImage : '');

            if (!imagePath) {
                setIsProcessing(false);
                return setStatusText('Error: Failed to obtain cloud storage path for converted resume image');
            }

            setStatusText('Preparing data...');
            const uuid = generateUUID();
            const data: Resume = {
                id: uuid,
                resumePath,
                imagePath,
                companyName,
                jobTitle,
                feedback: null as any,
            };
            await kv.set(`resume:${uuid}`, JSON.stringify(data));

            setStatusText('Analyzing...');
            const feedback = await ai.feedback(
                resumePath,
                prepareInstructions({ jobTitle, jobDescription }),
                imagePath
            );

            if (!feedback) {
                setIsProcessing(false);
                return setStatusText('Error: Failed to analyze resume with AI');
            }

            let rawContent = '';
            if (typeof feedback.message?.content === 'string') {
                rawContent = feedback.message.content;
            } else if (Array.isArray(feedback.message?.content)) {
                rawContent = feedback.message.content
                    .map((block: any) => typeof block === 'string' ? block : block?.text || '')
                    .join('\n');
            } else if ((feedback as any)?.text) {
                rawContent = (feedback as any).text;
            }

            const parsedFeedback = extractJSON(rawContent);
            data.feedback = sanitizeFeedback(parsedFeedback);

            await kv.set(`resume:${uuid}`, JSON.stringify(data));
            setStatusText('Analysis complete, redirecting...');
            console.log("Analysis success:", data);
            navigate(`/resume/${uuid}`);
        } catch (err) {
            console.error("Analysis workflow error:", err);
            setIsProcessing(false);
            const formattedMessage = formatError(err);
            setStatusText(`Error: ${formattedMessage}`);
        }
    };

    const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const form = e.currentTarget.closest('form');
        if (!form) return;
        const formData = new FormData(form);

        const companyName = formData.get('company-name') as string;
        const jobTitle = formData.get('job-title') as string;
        const jobDescription = formData.get('job-description') as string;

        if (!file) {
            setStatusText('Error: Please upload a PDF resume file.');
            return;
        }

        handleAnalyze({ companyName, jobTitle, jobDescription, file });
    };

    return (
        <main className="bg-[url('/images/bg-main.svg')] bg-cover">
            <Navbar />

            <section className="main-section">
                <div className="page-heading py-16">
                    <h1>Smart feedback for your dream job</h1>
                    {isProcessing ? (
                        <>
                            <h2>{statusText}</h2>
                            <img src="/images/resume-scan.gif" className="w-full" alt="scanning" />
                        </>
                    ) : (
                        <h2>{statusText ? statusText : "Drop your resume for an ATS score and improvement tips"}</h2>
                    )}
                    {!isProcessing && (
                        <form id="upload-form" onSubmit={handleSubmit} className="flex flex-col gap-4 mt-8">
                            <div className="form-div">
                                <label htmlFor="company-name">Company Name</label>
                                <input type="text" name="company-name" placeholder="Company Name" id="company-name" />
                            </div>
                            <div className="form-div">
                                <label htmlFor="job-title">Job Title</label>
                                <input type="text" name="job-title" placeholder="Job Title" id="job-title" />
                            </div>
                            <div className="form-div">
                                <label htmlFor="job-description">Job Description</label>
                                <textarea rows={5} name="job-description" placeholder="Job Description" id="job-description" />
                            </div>

                            <div className="form-div">
                                <label htmlFor="uploader">Upload Resume</label>
                                <FileUploader onFileSelect={handleFileSelect} />
                            </div>

                            <button className="primary-button" type="submit">
                                Analyze Resume
                            </button>
                        </form>
                    )}
                </div>
            </section>
        </main>
    );
};

export default Upload;
