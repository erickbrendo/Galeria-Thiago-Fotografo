import { GoogleAuthProvider, reauthenticateWithPopup, signInWithPopup } from 'firebase/auth';
import { auth } from './firebase';

export interface DriveItem {
  id: string;
  name: string;
  mimeType: string;
  thumbnailLink?: string;
  imageMediaMetadata?: {
    width?: number;
    height?: number;
  };
}

export class DriveApiError extends Error {
  status: number;
  apiDisabled: boolean;

  constructor(message: string, status: number, apiDisabled = false) {
    super(message);
    this.status = status;
    this.apiDisabled = apiDisabled;
  }
}

export async function authorizeGoogleDrive(): Promise<string> {
  const driveProvider = new GoogleAuthProvider();
  driveProvider.addScope('https://www.googleapis.com/auth/drive.readonly');
  driveProvider.setCustomParameters({ prompt: 'consent' });

  const result = auth.currentUser
    ? await reauthenticateWithPopup(auth.currentUser, driveProvider)
    : await signInWithPopup(auth, driveProvider);

  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Não foi possível obter permissão de leitura do Google Drive.');
  }
  return credential.accessToken;
}

export async function listDriveItems(
  accessToken: string,
  options?: { folderId?: string; searchQuery?: string }
): Promise<DriveItem[]> {
  const clauses = [
    'trashed = false',
    "(mimeType = 'application/vnd.google-apps.folder' or mimeType contains 'image/')",
  ];

  const search = options?.searchQuery?.trim();
  if (search) {
    const escaped = search.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    clauses.push(`name contains '${escaped}'`);
  } else if (options?.folderId) {
    clauses.push(`'${options.folderId}' in parents`);
  } else {
    clauses.push("'root' in parents");
  }

  const params = new URLSearchParams({
    q: clauses.join(' and '),
    fields: 'files(id,name,mimeType,thumbnailLink,imageMediaMetadata(width,height))',
    orderBy: 'folder,modifiedTime desc',
    pageSize: '100',
    includeItemsFromAllDrives: 'true',
    supportsAllDrives: 'true',
  });

  const response = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    let message = `Erro ao acessar o Google Drive (${response.status}).`;
    let apiDisabled = false;
    try {
      const errBody = await response.json();
      const rawMsg: string = errBody?.error?.message ?? '';
      if (
        response.status === 403 &&
        (rawMsg.includes('has not been used') || rawMsg.includes('is disabled'))
      ) {
        apiDisabled = true;
        message =
          'A API do Google Drive ainda não foi ativada neste projeto Google Cloud. Ative-a no link abaixo ou use a aba "Colar links do Drive".';
      } else if (rawMsg) {
        message = rawMsg;
      }
    } catch {
      // keep default message
    }
    throw new DriveApiError(message, response.status, apiDisabled);
  }

  const data = (await response.json()) as { files?: DriveItem[] };
  return data.files ?? [];
}

export async function downloadDriveImageBlob(
  accessToken: string,
  fileId: string
): Promise<Blob> {
  const response = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!response.ok) {
    throw new Error(`Falha ao baixar imagem do Google Drive (${response.status}).`);
  }
  return response.blob();
}
