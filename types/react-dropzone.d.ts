declare module 'react-dropzone' {
  export interface DropzoneOptions {
    onDrop?: (acceptedFiles: File[]) => void;
    multiple?: boolean;
    accept?: Record<string, string[]>;
    maxSize?: number;
    [key: string]: any;
  }

  export interface DropzoneState {
    getRootProps: (props?: any) => any;
    getInputProps: (props?: any) => any;
    isDragActive: boolean;
    acceptedFiles: File[];
    [key: string]: any;
  }

  export function useDropzone(options?: DropzoneOptions): DropzoneState;
}
