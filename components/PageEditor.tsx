import React, { useState, useRef, useEffect, useCallback, MouseEvent, DragEvent, useMemo } from 'react';
import html2canvas from 'html2canvas';
import { type Project, type Asset, type Layer, type CanvasPage, Character, StyleArchetype } from '../types';
import { Icon } from './Icon';
import { segmentImage, editIllustration, inpaintImage } from '../services/geminiService';
import { DropZone } from './DropZone';


interface PageEditorProps {
  project: Project;
  onProjectUpdate: (updates: Partial<Project>) => void;
  onError: (message: string) => void;
  isWalkthroughActive: boolean;
}

const fileToAsset = (file: File, type: 'background' | 'prop', folderId: string | null): Promise<Asset> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (event) => {
            if (event.target?.result) {
                resolve({
                    id: `${type}-${Date.now()}`,
                    name: file.name.replace(/\.[^/.]+$/, ""),
                    dataUrl: event.target.result as string,
                    mimeType: file.type,
                    folderId: folderId,
                });
            } else {
                reject(new Error('Failed to read file.'));
            }
        };
        reader.onerror = (error) => reject(error);
        reader.readAsDataURL(file);
    });
};


const LoadingSpinner: React.FC<{className?: string}> = ({className = 'h-5 w-5'}) => (
     <svg className={`animate-spin ${className}`} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
    </svg>
);

export const PageEditor: React.FC<PageEditorProps> = ({ project, onProjectUpdate, onError, isWalkthroughActive }) => {
  const [compositions, setCompositions] = useState<CanvasPage[]>(project.compositions || []);
  const [activePageIndex, setActivePageIndex] = useState<number>(0);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [clipboard, setClipboard] = useState<Omit<Layer, 'id'> | null>(null);
  
  type EditorMode = 'select' | 'edit' | 'removeBackground' | 'magicEraser';
  const [editorMode, setEditorMode] = useState<EditorMode | null>(null);
  const [activeLayerId, setActiveLayerId] = useState<string | null>(null);
  const [editPrompt, setEditPrompt] = useState('');

  const [isDrawing, setIsDrawing] = useState(false);
  const [hasMaskContent, setHasMaskContent] = useState(false);
  const maskCanvasRef = useRef<HTMLCanvasElement>(null);
  const [isLoading, setIsLoading] = useState(false);
  
  const [bgRemoveKeepMask, setBgRemoveKeepMask] = useState<string | null>(null);
  const [bgRemoveRemoveMask, setBgRemoveRemoveMask] = useState<string | null>(null);
  const [bgRemoveTool, setBgRemoveTool] = useState<'keep' | 'remove'>('keep');

  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const drawingCanvasRef = useRef<HTMLCanvasElement>(null);
  
  type AssetTab = 'illustrations' | 'characters' | 'scenes' | 'props';
  const [activeAssetTab, setActiveAssetTab] = useState<AssetTab>('illustrations');
  
  const [draggingState, setDraggingState] = useState<{ layerId: string; startX: number; startY: number; } | null>(null);
  const [resizingState, setResizingState] = useState<{ layerId: string; handle: 'tl' | 'tr' | 'bl' | 'br'; startX: number; startY: number; startWidth: number; startHeight: number; startMouseX: number; startMouseY: number; } | null>(null);
  
  const [draggedLayerId, setDraggedLayerId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);

  const [renamingLayerId, setRenamingLayerId] = useState<string | null>(null);
  const [renamingText, setRenamingText] = useState('');
  
  // --- Drawing Tool State ---
  type DrawTool = 'pen' | 'rectangle' | 'ellipse';
  const [activeDrawTool, setActiveDrawTool] = useState<DrawTool>('pen');
  const [drawColor, setDrawColor] = useState('#FFFFFF');
  const [lineWidth, setLineWidth] = useState(5);
  const [drawStartPoint, setDrawStartPoint] = useState<{x: number, y: number} | null>(null);
  const [drawingSnapshot, setDrawingSnapshot] = useState<ImageData | null>(null);


  useEffect(() => {
    if (compositions.length === 0) {
      const newPage: CanvasPage = { id: `canvaspage-${Date.now()}`, name: 'Page 1', layers: [] };
      setCompositions([newPage]);
    }
  }, [compositions.length]);
  
  const activePage = compositions[activePageIndex];
  const selectedLayer = activePage?.layers.find(l => l.id === selectedLayerId);
  const activeLayer = activePage?.layers.find(l => l.id === activeLayerId);

  const updateActivePage = useCallback((updater: (page: CanvasPage) => CanvasPage, isTransient: boolean = false) => {
    const newCompositions = [...compositions];
    if (!newCompositions[activePageIndex]) return;
    newCompositions[activePageIndex] = updater(newCompositions[activePageIndex]);
    setCompositions(newCompositions);
    if (!isTransient) {
        onProjectUpdate({ compositions: newCompositions });
    }
  }, [compositions, activePageIndex, onProjectUpdate]);

  const aspectRatio = useMemo(() => {
    switch(project.bookSize) {
        case '10" x 8" Landscape': return '10 / 8';
        case '11" x 8.5" Landscape': return '11 / 8.5';
        case '8.5" x 11" Portrait': return '8.5 / 11';
        case '8.5" x 8.5" Square':
        default:
            return '1 / 1';
    }
  }, [project.bookSize]);

  const handleDragOver = (e: React.DragEvent) => e.preventDefault();
  
  const findAssetById = (assetId: string): (Asset | Character | StyleArchetype) | undefined => {
    if (assetId.startsWith('page-illustration-')) {
        const pageId = assetId.replace('page-illustration-', '');
        const page = project.pages.find(p => p.id === pageId);
        if (page?.activeImageUrl) {
            return {
                id: assetId,
                name: `Page ${page.pageNumber} Illustration`,
                dataUrl: page.activeImageUrl,
                mimeType: 'image/jpeg',
                folderId: null
            } as Asset;
        }
    }
    return [...project.characters, ...project.backgrounds, ...project.props, ...project.styleArchetypes].find(a => a.id === assetId);
  }

  const handleDropOnCanvas = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) return;

    const assetId = e.dataTransfer.getData('text/plain');
    const asset = findAssetById(assetId);
    if (!asset || !canvasContainerRef.current) return;
    
    let assetData: Asset | undefined;
    if ('references' in asset) {
      if (asset.references.length > 0) assetData = asset.references[0];
    } else {
      assetData = asset as Asset;
    }

    if (!assetData || !assetData.dataUrl) return;

    const img = new Image();
    img.onload = () => {
        const canvasRect = canvasContainerRef.current!.getBoundingClientRect();
        const dropX = e.clientX - canvasRect.left;
        const dropY = e.clientY - canvasRect.top;
        
        const MAX_DIM = canvasRect.width * 0.3; // 30% of canvas width
        const aspect = img.width / img.height;
        let width = MAX_DIM;
        let height = width / aspect;
        if (height > MAX_DIM) {
            height = MAX_DIM;
            width = height * aspect;
        }

        const newLayer: Layer = {
            id: `layer-${Date.now()}`, name: asset.name, type: 'image', assetId: asset.id, dataUrl: assetData!.dataUrl,
            x: dropX - width / 2, y: dropY - height / 2, width, height,
            rotation: 0, isVisible: true, opacity: 1,
        };
        updateActivePage(page => ({ ...page, layers: [...page.layers, newLayer] }));
    }
    img.src = assetData.dataUrl;
  };
  
  const handleDropOnLayer = async (e: DragEvent<HTMLDivElement>, layerId: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        const file = e.dataTransfer.files[0];
        if (file.type.startsWith('image/')) {
            const tempAsset = await fileToAsset(file, 'prop', null);
            updateLayer(layerId, { dataUrl: tempAsset.dataUrl, assetId: undefined });
        }
    }
  };


  const handleAssetUpload = async (files: FileList, type: 'background' | 'prop') => {
    try {
        const newAssets = await Promise.all(Array.from(files).map(file => fileToAsset(file, type, null)));
        if (type === 'background') {
            onProjectUpdate({ backgrounds: [...project.backgrounds, ...newAssets] });
        } else {
            onProjectUpdate({ props: [...project.props, ...newAssets] });
        }
    } catch (error) {
        console.error(error);
        onError("Failed to upload and process files.");
    }
  };

  const handleAddText = () => {
     const newLayer: Layer = {
      id: `layer-${Date.now()}`, name: 'New Text', type: 'text', text: 'New Text', fontSize: 48, color: '#FFFFFF',
      x: 100, y: 100, width: 300, height: 70, rotation: 0, isVisible: true, opacity: 1,
    };
    updateActivePage(page => ({ ...page, layers: [...page.layers, newLayer] }));
    setSelectedLayerId(newLayer.id);
  };
  
  const updateLayer = (layerId: string, updates: Partial<Layer>, isTransient: boolean = false) => {
    updateActivePage(page => ({
      ...page, layers: page.layers.map(l => l.id === layerId ? {...l, ...updates} : l),
    }), isTransient);
  };
  
  const handleLayerMouseDown = (e: MouseEvent, layerId: string) => { 
    if (editorMode) return;
    const layer = activePage?.layers.find(l => l.id === layerId);
    if (!layer || layer.type === 'drawing') return;

    e.stopPropagation(); 
    setSelectedLayerId(layerId);
    setDraggingState({
      layerId,
      startX: e.clientX - layer.x,
      startY: e.clientY - layer.y,
    });
  };

  const handleResizeStart = (e: MouseEvent, layerId: string, handle: 'tl' | 'tr' | 'bl' | 'br') => {
    e.stopPropagation();
    const layer = activePage?.layers.find(l => l.id === layerId);
    if (!layer) return;
    setResizingState({
        layerId, handle,
        startX: layer.x, startY: layer.y,
        startWidth: layer.width, startHeight: layer.height,
        startMouseX: e.clientX, startMouseY: e.clientY,
    });
  };

  useEffect(() => {
    const handleMouseMove = (e: globalThis.MouseEvent) => {
        if (resizingState) {
            const { layerId, handle, startX, startY, startWidth, startHeight, startMouseX, startMouseY } = resizingState;
            const dx = e.clientX - startMouseX;
            const dy = e.clientY - startMouseY;
            const aspectRatio = startWidth / startHeight;

            let newWidth = startWidth;
            let newHeight = startHeight;
            let newX = startX;
            let newY = startY;

            if (handle === 'br') { newWidth = startWidth + dx; newHeight = startHeight + dy; }
            if (handle === 'bl') { newWidth = startWidth - dx; newHeight = startHeight + dy; newX = startX + dx; }
            if (handle === 'tr') { newWidth = startWidth + dx; newHeight = startHeight - dy; newY = startY + dy; }
            if (handle === 'tl') { newWidth = startWidth - dx; newHeight = startHeight - dy; newX = startX + dx; newY = startY + dy; }

            if (Math.abs(dx) > Math.abs(dy)) {
                newHeight = newWidth / aspectRatio;
            } else {
                newWidth = newHeight * aspectRatio;
            }

            if (handle.includes('t')) newY = startY + (startHeight - newHeight);
            if (handle.includes('l')) newX = startX + (startWidth - newWidth);
            
            updateLayer(layerId, { width: Math.max(20, newWidth), height: Math.max(20, newHeight), x: newX, y: newY }, true);
        
        } else if (draggingState && canvasContainerRef.current) {
            const canvasRect = canvasContainerRef.current.getBoundingClientRect();
            const newX = e.clientX - draggingState.startX;
            const newY = e.clientY - draggingState.startY;
            updateLayer(draggingState.layerId, { x: newX, y: newY }, true);
        }
    };
    const handleMouseUp = () => {
        if(resizingState || draggingState){
             updateActivePage(page => ({ ...page }), false);
        }
        setDraggingState(null);
        setResizingState(null);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [draggingState, resizingState, updateLayer, updateActivePage]);


  const getMaskCanvasContext = () => maskCanvasRef.current?.getContext('2d');
  
  const clearMaskCanvas = useCallback(() => {
    const ctx = getMaskCanvasContext();
    if (ctx) ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    setHasMaskContent(false);
  }, []);
  
  useEffect(() => {
    clearMaskCanvas();
    if (!activeLayerId) setEditorMode(null);
  }, [activeLayerId, clearMaskCanvas]);

  const handleExport = async () => {
    if (!canvasContainerRef.current) return;
    setIsLoading(true);
    setSelectedLayerId(null); 
    await new Promise(r => setTimeout(r, 100)); 
    try {
        const canvas = await html2canvas(canvasContainerRef.current, { backgroundColor: null });
        const link = document.createElement('a');
        link.href = canvas.toDataURL('image/png');
        link.download = `${project.title}-${activePage.name.replace(/\s+/g, '-')}.png`;
        link.click();
    } catch (e) {
        onError("Failed to export image.");
    } finally {
        setIsLoading(false);
    }
  };
  
  const handleCopyLayer = () => {
      if (!selectedLayer) return;
      const { id, ...layerToCopy } = selectedLayer;
      setClipboard(layerToCopy);
  };

  const handlePasteLayer = () => {
      if (!clipboard) return;
      const newLayer: Layer = {
          ...clipboard,
          id: `layer-${Date.now()}`,
          name: `${clipboard.name} Copy`,
          x: clipboard.x + 20,
          y: clipboard.y + 20,
      };
      updateActivePage(page => ({ ...page, layers: [...page.layers, newLayer] }));
      setSelectedLayerId(newLayer.id);
  };
  
  const handleDuplicateLayer = (layerId: string) => {
    const sourceLayer = activePage.layers.find(l => l.id === layerId);
    if (!sourceLayer) return;
    const newLayer: Layer = {
        ...sourceLayer,
        id: `layer-${Date.now()}`,
        name: `${sourceLayer.name} Copy`,
        x: sourceLayer.x + 20,
        y: sourceLayer.y + 20,
    };
    updateActivePage(page => ({ ...page, layers: [...page.layers, newLayer] }));
    setSelectedLayerId(newLayer.id);
  };


  const handleApplyLayerEdit = async () => {
      if (!activeLayerId || !maskCanvasRef.current || !hasMaskContent || !editPrompt) return;
      const layer = activePage.layers.find(l => l.id === activeLayerId);
      if (!layer || !layer.dataUrl) { onError("Source layer for edit is invalid."); return; }

      setIsLoading(true);
      onError('');
      try {
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error("Could not get canvas context");
          
          const loadImage = (src: string): Promise<HTMLImageElement> => new Promise((resolve, reject) => {
              const img = new Image();
              img.onload = () => resolve(img);
              img.onerror = reject;
              img.crossOrigin = "anonymous";
              img.src = src;
          });
  
          const baseImg = await loadImage(layer.dataUrl);
          const maskImg = await loadImage(maskCanvasRef.current.toDataURL());
  
          canvas.width = baseImg.width;
          canvas.height = baseImg.height;
          ctx.drawImage(baseImg, 0, 0);
          ctx.drawImage(maskImg, 0, 0, baseImg.width, baseImg.height);
          
          const compositeImageDataUrl = canvas.toDataURL('image/png');
          const compositeAsset: Asset = { id: 'composite-edit', name: 'composite-edit', dataUrl: compositeImageDataUrl, mimeType: 'image/png', folderId: null };
  
          const { imageUrl: editedImageUrl } = await editIllustration(compositeAsset, editPrompt);
          
          updateLayer(activeLayerId, { dataUrl: editedImageUrl });
          setActiveLayerId(null);
          setEditPrompt('');
          clearMaskCanvas();
      } catch (e) {
          onError(e instanceof Error ? e.message : 'An unknown error occurred during edit.');
      } finally {
          setIsLoading(false);
      }
  };

  const handleMagicErase = async () => {
    if (!activeLayerId || !maskCanvasRef.current || !hasMaskContent) return;
    const layer = activePage.layers.find(l => l.id === activeLayerId);
    if (!layer || !layer.dataUrl) { onError("Source layer for Magic Eraser is invalid."); return; }

    setIsLoading(true);
    onError('');
    try {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error("Could not get canvas context");

        const loadImage = (src: string): Promise<HTMLImageElement> => new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.crossOrigin = "anonymous";
            img.src = src;
        });

        const baseImg = await loadImage(layer.dataUrl);
        const maskImg = await loadImage(maskCanvasRef.current.toDataURL());

        canvas.width = baseImg.width;
        canvas.height = baseImg.height;
        ctx.drawImage(baseImg, 0, 0);
        ctx.drawImage(maskImg, 0, 0, baseImg.width, baseImg.height);
        
        const compositeImageDataUrl = canvas.toDataURL('image/png');
        const compositeAsset: Asset = { id: 'composite-erase', name: 'composite-erase', dataUrl: compositeImageDataUrl, mimeType: 'image/png', folderId: null };
        
        const { imageUrl: inpaintedImageUrl } = await inpaintImage(compositeAsset);

        updateLayer(activeLayerId, { dataUrl: inpaintedImageUrl });
        setActiveLayerId(null);
        clearMaskCanvas();
    } catch (e) {
        onError(e instanceof Error ? e.message : 'An unknown error occurred during Magic Erase.');
    } finally {
        setIsLoading(false);
    }
  };

  const handleSmartSelect = async () => {
    if (!activeLayerId || !maskCanvasRef.current || !hasMaskContent) return;
    const layer = activePage.layers.find(l => l.id === activeLayerId);
    if (!layer || !layer.dataUrl) { onError("Source layer for smart select is invalid."); return; }
    
    const sourceAsset: Asset = {
        id: layer.assetId || `layer-img-${layer.id}`, name: 'Canvas Layer', dataUrl: layer.dataUrl,
        mimeType: layer.dataUrl.match(/data:(image\/\w+);/)?.[1] || 'image/png', folderId: null
    };

    setIsLoading(true);
    onError('');
    try {
        const maskDataUrl = maskCanvasRef.current.toDataURL();
        const newProp = await segmentImage(sourceAsset, maskDataUrl);
        onProjectUpdate({ props: [...project.props, newProp] });

        // Add the new prop immediately to the canvas as a new layer ("sticker")
        const img = new Image();
        img.onload = () => {
          const MAX_DIM = 200;
          const aspect = img.width / img.height;
          let width = MAX_DIM;
          let height = width / aspect;
          if (height > MAX_DIM) {
              height = MAX_DIM;
              width = height * aspect;
          }

          const newLayer: Layer = {
            id: `layer-${Date.now()}`,
            name: newProp.name,
            type: 'image',
            assetId: newProp.id,
            dataUrl: newProp.dataUrl,
            x: layer.x + 20,
            y: layer.y + 20,
            width: width,
            height: height,
            rotation: 0,
            isVisible: true,
            opacity: 1,
          };
          updateActivePage(page => ({ ...page, layers: [...page.layers, newLayer] }));
          setSelectedLayerId(newLayer.id);
        }
        img.src = newProp.dataUrl;

    } catch (e) {
        onError(e instanceof Error ? e.message : "Failed to extract object.");
    } finally {
        setIsLoading(false);
        setActiveLayerId(null);
    }
  };

  const handleMaskDrawing = (e: MouseEvent, type: 'start' | 'move' | 'stop') => {
    e.stopPropagation();
    const ctx = getMaskCanvasContext();
    if (!ctx) return;
    
    if (type === 'start') {
        ctx.beginPath();
        ctx.moveTo(e.nativeEvent.offsetX, e.nativeEvent.offsetY);
        setIsDrawing(true);
        setHasMaskContent(true);
    } else if (type === 'move' && isDrawing) {
        ctx.lineTo(e.nativeEvent.offsetX, e.nativeEvent.offsetY);
        let strokeStyle = 'rgba(255, 0, 255, 0.7)'; // Default: Pink for editing/selection
        if (editorMode === 'magicEraser') {
            strokeStyle = 'rgba(255, 0, 0, 0.7)'; // Red for removal
        } else if (editorMode === 'removeBackground') {
            strokeStyle = bgRemoveTool === 'keep' ? 'rgba(0, 255, 0, 0.7)' : 'rgba(255, 0, 0, 0.7)';
        }

        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = 20;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
    } else if (type === 'stop') {
        setIsDrawing(false);
        if (editorMode === 'removeBackground') {
            const maskData = ctx.canvas.toDataURL();
            if (bgRemoveTool === 'keep') setBgRemoveKeepMask(maskData);
            else setBgRemoveRemoveMask(maskData);
        }
    }
  };
  
  const handleLayerDrop = (e: DragEvent, targetLayerId: string) => {
    e.preventDefault();
    e.stopPropagation();
    const sourceLayerId = draggedLayerId;
    setDraggedLayerId(null);
    setDropTargetId(null);

    if (!sourceLayerId || sourceLayerId === targetLayerId) return;

    updateActivePage(page => {
      const layers = [...page.layers];
      const sourceIndex = layers.findIndex(l => l.id === sourceLayerId);
      const targetIndex = layers.findIndex(l => l.id === targetLayerId);

      if (sourceIndex === -1 || targetIndex === -1) return page;

      const [removed] = layers.splice(sourceIndex, 1);
      layers.splice(targetIndex, 0, removed);
      
      return { ...page, layers };
    });
  };
  
  // --- Drawing Tool Handlers ---
  const handleAddDrawingLayer = () => {
    if (!canvasContainerRef.current) return;
    const { clientWidth, clientHeight } = canvasContainerRef.current;
    const newLayer: Layer = {
      id: `layer-draw-${Date.now()}`,
      name: `Drawing ${activePage.layers.filter(l => l.type === 'drawing').length + 1}`,
      type: 'drawing',
      dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', // 1x1 transparent pixel
      x: 0,
      y: 0,
      width: clientWidth,
      height: clientHeight,
      rotation: 0,
      isVisible: true,
      opacity: 1,
    };
    updateActivePage(page => ({...page, layers: [...page.layers, newLayer]}));
    setSelectedLayerId(newLayer.id);
  };

  useEffect(() => {
    const ctx = drawingCanvasRef.current?.getContext('2d');
    if (!ctx) return;
  
    if (selectedLayer?.type === 'drawing') {
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      if (selectedLayer.dataUrl && selectedLayer.dataUrl !== 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=') {
        const img = new Image();
        img.onload = () => {
          ctx.drawImage(img, 0, 0, ctx.canvas.width, ctx.canvas.height);
        };
        img.src = selectedLayer.dataUrl;
      }
    } else {
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    }
  }, [selectedLayer, activePageIndex]);

  const handleDrawStart = (e: MouseEvent) => {
    if (selectedLayer?.type !== 'drawing' || !drawingCanvasRef.current) return;
    const ctx = drawingCanvasRef.current.getContext('2d')!;
    const { offsetX, offsetY } = e.nativeEvent;

    setDrawStartPoint({ x: offsetX, y: offsetY });
    setIsDrawing(true);
    setDrawingSnapshot(ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height));

    if (activeDrawTool === 'pen') {
        ctx.beginPath();
        ctx.moveTo(offsetX, offsetY);
    }
  };

  const handleDrawMove = (e: MouseEvent) => {
    if (!isDrawing || !drawingCanvasRef.current || !drawStartPoint) return;
    const ctx = drawingCanvasRef.current.getContext('2d')!;
    const { offsetX, offsetY } = e.nativeEvent;
    
    ctx.strokeStyle = drawColor;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    
    if (activeDrawTool === 'pen') {
        ctx.lineTo(offsetX, offsetY);
        ctx.stroke();
    } else if ((activeDrawTool === 'rectangle' || activeDrawTool === 'ellipse') && drawingSnapshot) {
        ctx.putImageData(drawingSnapshot, 0, 0); // Restore snapshot
        const width = offsetX - drawStartPoint.x;
        const height = offsetY - drawStartPoint.y;
        ctx.beginPath();
        if (activeDrawTool === 'rectangle') {
            ctx.rect(drawStartPoint.x, drawStartPoint.y, width, height);
        } else {
            ctx.ellipse(drawStartPoint.x + width / 2, drawStartPoint.y + height / 2, Math.abs(width / 2), Math.abs(height / 2), 0, 0, 2 * Math.PI);
        }
        ctx.stroke();
    }
  };

  const handleDrawEnd = () => {
    if (isDrawing && selectedLayer?.type === 'drawing' && drawingCanvasRef.current) {
        const newDataUrl = drawingCanvasRef.current.toDataURL();
        updateLayer(selectedLayer.id, { dataUrl: newDataUrl });
    }
    setIsDrawing(false);
    setDrawStartPoint(null);
    setDrawingSnapshot(null);
  };

  
  const AssetTabButton: React.FC<{ tab: AssetTab; label: string; icon: 'layout-template' | 'character' | 'scene' | 'cube'}> = ({ tab, label, icon }) => (
    <button onClick={() => setActiveAssetTab(tab)} className={`relative flex-1 flex flex-col items-center justify-center gap-1 p-2 text-xs font-medium transition-colors ${activeAssetTab === tab ? 'text-yellow-400 bg-neutral-800' : 'text-neutral-400 hover:bg-neutral-800/50'}`}>
      <Icon name={icon} className="w-5 h-5" />
      {label}
    </button>
  );

  const ResizeHandle: React.FC<{ onMouseDown: (e: MouseEvent) => void; position: string; cursor: string; }> = ({ onMouseDown, position, cursor }) => (
    <div
      onMouseDown={onMouseDown}
      className={`absolute w-3 h-3 bg-white border border-neutral-400 rounded-full z-20 ${position}`}
      style={{ cursor }}
    />
  );

  return (
    <div className="flex w-full h-full bg-black">
      {/* Left Panel: Asset Library */}
      <div className="w-64 bg-neutral-900 flex-shrink-0 flex flex-col border-r border-neutral-800">
          <div className="p-4 border-b border-neutral-800"><h3 className="font-semibold">Asset Library</h3></div>
          <div className="flex border-b border-neutral-800">
             <AssetTabButton tab="illustrations" label="Illustrations" icon="layout-template" />
             <AssetTabButton tab="characters" label="Characters" icon="character" />
             <AssetTabButton tab="scenes" label="Scenes" icon="scene" />
             <AssetTabButton tab="props" label="Props" icon="cube" />
          </div>
          <div className="flex-grow overflow-y-auto">
            {activeAssetTab === 'illustrations' && (
                <div className="p-2 space-y-1">
                    {project.pages.filter(p => p.activeImageUrl).map(page => (
                        <div key={`page-ill-${page.id}`} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', `page-illustration-${page.id}`)} className="p-2 rounded-md hover:bg-neutral-800 cursor-grab flex items-center gap-2">
                            <img src={page.activeImageUrl} className="w-10 h-10 object-cover bg-black/20 rounded-sm flex-shrink-0" />
                            <span className="text-xs text-neutral-300 truncate">Page {page.pageNumber}</span>
                        </div>
                    ))}
                </div>
            )}
            {activeAssetTab === 'characters' && ( <div className="p-2 space-y-1"> {project.characters.map(asset => { const displayAsset = 'references' in asset && asset.references.length > 0 ? asset.references[0] : (asset as unknown as Asset); if (!displayAsset.dataUrl) return null; return ( <div key={asset.id} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', asset.id)} className="p-2 rounded-md hover:bg-neutral-800 cursor-grab flex items-center gap-2"> <img src={displayAsset.dataUrl} className="w-10 h-10 object-contain bg-black/20 rounded-sm flex-shrink-0" /> <span className="text-xs text-neutral-300 truncate">{asset.name}</span> </div> ) })} </div> )}
            {activeAssetTab === 'scenes' && ( <DropZone onFilesDrop={(files) => handleAssetUpload(files, 'background')} className="h-full"> <div className="p-2 space-y-1"> {project.backgrounds.map(asset => ( <div key={asset.id} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', asset.id)} className="p-2 rounded-md hover:bg-neutral-800 cursor-grab flex items-center gap-2"> <img src={asset.dataUrl} className="w-10 h-10 object-cover bg-black/20 rounded-sm flex-shrink-0" /> <span className="text-xs text-neutral-300 truncate">{asset.name}</span> </div> ))} </div> </DropZone> )}
            {activeAssetTab === 'props' && ( <DropZone onFilesDrop={(files) => handleAssetUpload(files, 'prop')} className="h-full"> <div className="p-2 space-y-1"> {project.props.map(asset => ( <div key={asset.id} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', asset.id)} className="p-2 rounded-md hover:bg-neutral-800 cursor-grab flex items-center gap-2"> <img src={asset.dataUrl} className="w-10 h-10 object-contain bg-black/20 rounded-sm flex-shrink-0" /> <span className="text-xs text-neutral-300 truncate">{asset.name}</span> </div> ))} </div> </DropZone> )}
          </div>
      </div>
      {/* Center Panel */}
      <div className="flex-1 flex flex-col">
        <div className="flex-shrink-0 p-2 border-b border-neutral-800 bg-neutral-950 flex items-center gap-3">
          <button onClick={handleAddText} className="flex items-center gap-2 px-3 py-1.5 text-sm rounded-md bg-neutral-700 hover:bg-neutral-600"> <Icon name="plus" className="w-4 h-4" /> Add Text </button>
          <button onClick={handleAddDrawingLayer} className="flex items-center gap-2 px-3 py-1.5 text-sm rounded-md bg-blue-600 text-white hover:bg-blue-500"> <Icon name="pen-tool" className="w-4 h-4" /> Add Drawing Layer </button>
          <button onClick={handlePasteLayer} disabled={!clipboard} className="flex items-center gap-2 px-3 py-1.5 text-sm rounded-md bg-neutral-700 hover:bg-neutral-600 disabled:opacity-50 disabled:cursor-not-allowed"> <Icon name="clipboard" className="w-4 h-4" /> Paste </button>
          <button onClick={() => setEditorMode(editorMode === 'select' ? null : 'select')} className={`flex items-center gap-2 px-3 py-1.5 text-sm rounded-md transition-colors ${editorMode === 'select' ? 'bg-yellow-400 text-black' : 'bg-neutral-700 hover:bg-neutral-600'}`}> <Icon name="sparkles" className="w-4 h-4" /> Smart Select </button>
          <button onClick={() => setEditorMode(editorMode === 'magicEraser' ? null : 'magicEraser')} className={`flex items-center gap-2 px-3 py-1.5 text-sm rounded-md transition-colors ${editorMode === 'magicEraser' ? 'bg-yellow-400 text-black' : 'bg-neutral-700 hover:bg-neutral-600'}`}> <Icon name="eraser" className="w-4 h-4" /> Magic Eraser </button>
          <button onClick={handleExport} disabled={isLoading} className="ml-auto flex items-center gap-2 px-3 py-1.5 text-sm rounded-md bg-emerald-600 text-white hover:bg-emerald-500" title="Export current page as a flattened PNG image"> <Icon name="download" className="w-4 h-4" /> Export PNG </button>
          {(editorMode === 'select' || editorMode === 'magicEraser') && <span className="text-xs text-yellow-400">Click an image layer to start...</span>}
        </div>
        <div className="flex-grow p-4 overflow-auto flex items-center justify-center">
            <div className="w-full h-full max-w-[1200px] max-h-[90vh] flex items-center justify-center">
                <div ref={canvasContainerRef} onDragOver={handleDragOver} onDrop={handleDropOnCanvas} className="relative bg-neutral-900 shadow-2xl overflow-hidden w-full" style={{ aspectRatio }}>
                    {activePage?.layers.map(layer => (
                        <div key={layer.id} onMouseDown={(e) => handleLayerMouseDown(e, layer.id)} onClick={() => { setSelectedLayerId(layer.id); if (editorMode && layer.type === 'image') setActiveLayerId(layer.id); }} onDragOver={handleDragOver} onDrop={(e) => handleDropOnLayer(e, layer.id)} className={`absolute group ${selectedLayerId === layer.id && layer.type !== 'drawing' ? 'ring-2 ring-yellow-400' : ''} ${editorMode && layer.type==='image' ? 'cursor-pointer hover:ring-2 hover:ring-blue-400' : ''} ${layer.type !== 'drawing' && (draggingState?.layerId === layer.id ? 'cursor-grabbing' : 'cursor-grab')}`} style={{ left: layer.x, top: layer.y, width: layer.width, height: layer.height, transform: `rotate(${layer.rotation}deg)`, visibility: layer.isVisible ? 'visible' : 'hidden', pointerEvents: layer.type === 'drawing' ? 'none' : 'auto', opacity: layer.opacity ?? 1 }}>
                            {layer.type === 'image' && layer.dataUrl && <img src={layer.dataUrl} className="w-full h-full object-contain pointer-events-none" />}
                            {layer.type === 'drawing' && layer.dataUrl && <img src={layer.dataUrl} className="w-full h-full object-contain pointer-events-none" />}
                            {layer.type === 'text' && ( <div className="w-full h-full flex items-center justify-center pointer-events-none p-1" style={{ fontSize: layer.fontSize, color: layer.color, whiteSpace: 'pre-wrap', overflow: 'hidden' }}> {layer.text} </div> )}
                            {activeLayerId === layer.id && (editorMode === 'select' || editorMode === 'edit' || editorMode === 'removeBackground' || editorMode === 'magicEraser') && ( <div className="absolute inset-0 bg-blue-500/20"> <canvas ref={maskCanvasRef} width={layer.width} height={layer.height} className="absolute inset-0 cursor-crosshair" onMouseDown={(e) => handleMaskDrawing(e, 'start')} onMouseMove={(e) => handleMaskDrawing(e, 'move')} onMouseUp={(e) => handleMaskDrawing(e, 'stop')} onMouseLeave={(e) => handleMaskDrawing(e, 'stop')} /> </div> )}
                             {selectedLayerId === layer.id && layer.type === 'image' && !activeLayerId && (
                                <>
                                    <ResizeHandle onMouseDown={(e) => handleResizeStart(e, layer.id, 'tl')} position="-top-1.5 -left-1.5" cursor="nwse-resize" />
                                    <ResizeHandle onMouseDown={(e) => handleResizeStart(e, layer.id, 'tr')} position="-top-1.5 -right-1.5" cursor="nesw-resize" />
                                    <ResizeHandle onMouseDown={(e) => handleResizeStart(e, layer.id, 'bl')} position="-bottom-1.5 -left-1.5" cursor="nesw-resize" />
                                    <ResizeHandle onMouseDown={(e) => handleResizeStart(e, layer.id, 'br')} position="-bottom-1.5 -right-1.5" cursor="nwse-resize" />
                                </>
                             )}
                        </div>
                    ))}
                    <canvas ref={drawingCanvasRef} className={`absolute inset-0 z-10 cursor-crosshair ${selectedLayer?.type === 'drawing' ? 'pointer-events-auto' : 'pointer-events-none'}`} onMouseDown={handleDrawStart} onMouseMove={handleDrawMove} onMouseUp={handleDrawEnd} onMouseLeave={handleDrawEnd} width={canvasContainerRef.current?.clientWidth} height={canvasContainerRef.current?.clientHeight} />
                </div>
            </div>
        </div>
        <div className="flex-shrink-0 p-2 border-t border-neutral-800 bg-neutral-950 flex items-center gap-3 h-32">
          {compositions.map((page, index) => ( <div key={page.id} onClick={() => setActivePageIndex(index)} className={`h-full p-1 rounded-md cursor-pointer ${activePageIndex === index ? 'bg-yellow-400' : 'bg-transparent'}`}> <div className="w-28 h-full bg-neutral-800 rounded-sm overflow-hidden flex flex-col items-center justify-center relative"> <span className="text-xs text-neutral-500">{page.name}</span> </div> </div> ))}
          <button onClick={() => { const newPage: CanvasPage = { id: `canvaspage-${Date.now()}`, name: `Page ${compositions.length + 1}`, layers: [] }; setCompositions([...compositions, newPage]); }} className="w-28 h-full rounded-md border-2 border-dashed border-neutral-700 flex flex-col items-center justify-center text-neutral-500 hover:border-yellow-400 hover:text-yellow-400"> <Icon name="plus" className="w-8 h-8"/> </button>
        </div>
      </div>
      {/* Right Panel: Layers & Properties */}
      <div className="w-80 bg-neutral-900 flex-shrink-0 flex flex-col border-l border-neutral-800">
        { (editorMode === 'select' && activeLayerId) ? (
            <div className="flex-grow p-4"> <h3 className="font-semibold mb-2">Smart Select</h3> <p className="text-xs text-neutral-400 mb-4">Draw a mask on the canvas over the object you want to extract. The AI will create a new prop from it.</p> <div className="space-y-2"> <button onClick={handleSmartSelect} disabled={isLoading || !hasMaskContent} className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-bold text-black bg-yellow-400 rounded-md hover:bg-yellow-500 disabled:bg-neutral-600 disabled:text-neutral-400 disabled:cursor-not-allowed"> {isLoading ? <LoadingSpinner/> : <Icon name="sparkles" className="w-4 h-4"/>} Extract Object </button> <button onClick={clearMaskCanvas} className="w-full text-center text-xs py-1 text-neutral-400 hover:text-white bg-neutral-700 rounded-md">Clear Mask</button> </div> <button onClick={() => setActiveLayerId(null) } className="w-full mt-4 text-center text-xs text-neutral-400 hover:text-white">Cancel</button> </div>
        ) : (editorMode === 'magicEraser' && activeLayerId) ? (
            <div className="flex-grow p-4"> <h3 className="font-semibold mb-2">Magic Eraser</h3> <p className="text-xs text-neutral-400 mb-4">Draw over the object you want to remove. The AI will fill in the background.</p> <div className="space-y-2"> <button onClick={handleMagicErase} disabled={isLoading || !hasMaskContent} className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-bold text-black bg-yellow-400 rounded-md hover:bg-yellow-500 disabled:bg-neutral-600 disabled:text-neutral-400 disabled:cursor-not-allowed"> {isLoading ? <LoadingSpinner/> : <Icon name="eraser" className="w-4 h-4"/>} Erase Object </button> <button onClick={clearMaskCanvas} className="w-full text-center text-xs py-1 text-neutral-400 hover:text-white bg-neutral-700 rounded-md">Clear Mask</button> </div> <button onClick={() => setActiveLayerId(null) } className="w-full mt-4 text-center text-xs text-neutral-400 hover:text-white">Cancel</button> </div>
        ) : (editorMode === 'edit' && activeLayerId) ? (
            <div className="flex-grow p-4"> <h3 className="font-semibold mb-2">In-place Edit</h3> <p className="text-xs text-neutral-400 mb-4">Draw a mask on the object, then describe how you want to change it.</p> <div className="space-y-3"> <div> <label className="text-xs text-neutral-400">Edit Instruction</label> <textarea value={editPrompt} onChange={e => setEditPrompt(e.target.value)} placeholder="e.g., make the hat blue" className="w-full p-1 bg-neutral-800 rounded-md text-sm mt-1 h-20 resize-none"/> </div> <div className="space-y-2"> <button onClick={handleApplyLayerEdit} disabled={isLoading || !hasMaskContent || !editPrompt} className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-bold text-black bg-yellow-400 rounded-md hover:bg-yellow-500 disabled:bg-neutral-600 disabled:text-neutral-400 disabled:cursor-not-allowed"> {isLoading ? <LoadingSpinner/> : 'Apply Edit'} </button> <button onClick={clearMaskCanvas} className="w-full text-center text-xs py-1 text-neutral-400 hover:text-white bg-neutral-700 rounded-md">Clear Mask</button> </div> </div> <button onClick={() => setActiveLayerId(null) } className="w-full mt-4 text-center text-xs text-neutral-400 hover:text-white">Cancel</button> </div>
        ) : (selectedLayer?.type === 'drawing') ? (
            <div className="flex flex-col h-full">
                <div className="p-4 border-b border-neutral-800 flex items-center justify-between"><h3 className="font-semibold">Drawing Tools</h3><button onClick={() => setSelectedLayerId(null)} className="px-3 py-1 text-xs bg-neutral-700 hover:bg-neutral-600 rounded-md">Done</button></div>
                <div className="p-4 space-y-4">
                    {/* Tool Selection */}
                    <div className="flex gap-2 bg-neutral-800 p-1 rounded-md">
                        <button onClick={() => setActiveDrawTool('pen')} className={`flex-1 p-2 rounded-sm text-xs flex items-center justify-center gap-1.5 ${activeDrawTool === 'pen' ? 'bg-yellow-400 text-black' : 'hover:bg-neutral-700'}`}><Icon name="pencil" className="w-4 h-4" /> Pen</button>
                        <button onClick={() => setActiveDrawTool('rectangle')} className={`flex-1 p-2 rounded-sm text-xs flex items-center justify-center gap-1.5 ${activeDrawTool === 'rectangle' ? 'bg-yellow-400 text-black' : 'hover:bg-neutral-700'}`}><Icon name="rectangle" className="w-4 h-4" /> Rect</button>
                        <button onClick={() => setActiveDrawTool('ellipse')} className={`flex-1 p-2 rounded-sm text-xs flex items-center justify-center gap-1.5 ${activeDrawTool === 'ellipse' ? 'bg-yellow-400 text-black' : 'hover:bg-neutral-700'}`}><Icon name="circle" className="w-4 h-4" /> Ellipse</button>
                    </div>
                    {/* Color Palette */}
                    <div>
                        <div className="grid grid-cols-8 gap-2">
                            {['#FFFFFF', '#000000', '#FF3B30', '#FF9500', '#FFCC00', '#4CD964', '#5AC8FA', '#007AFF'].map(color => (
                                <button key={color} onClick={() => setDrawColor(color)} className={`w-full h-6 rounded-md ${drawColor === color ? 'ring-2 ring-offset-2 ring-offset-neutral-900 ring-white' : ''}`} style={{ backgroundColor: color }} />
                            ))}
                        </div>
                    </div>
                    {/* Line Width */}
                    <div>
                        <label className="text-xs text-neutral-400">Line Width: {lineWidth}px</label>
                        <input type="range" min="1" max="50" value={lineWidth} onChange={e => setLineWidth(parseInt(e.target.value))} className="w-full mt-1"/>
                    </div>
                </div>
            </div>
        ) : ( <>
                <div className="p-4 border-b border-neutral-800"><h3 className="font-semibold">Layers</h3></div>
                <div className="flex-grow overflow-y-auto p-2">
                    {activePage?.layers.slice().reverse().map(layer => {
                        const isRenaming = renamingLayerId === layer.id;

                        const handleRenameSubmit = () => {
                            if (renamingText.trim()) {
                                updateLayer(layer.id, { name: renamingText.trim() });
                            }
                            setRenamingLayerId(null);
                        };

                        return (
                        <div
                            key={layer.id}
                            draggable={layer.type !== 'drawing'}
                            // FIX: The `onDragStart` handler contained a redundant `if` statement that caused a TypeScript error
                            // because the event does not fire on non-draggable elements. The condition was removed.
                            onDragStart={(e) => { e.dataTransfer.setData('text/plain', layer.id); setDraggedLayerId(layer.id); }}
                            onDragOver={(e) => { e.preventDefault(); if (draggedLayerId && draggedLayerId !== layer.id) setDropTargetId(layer.id); }}
                            onDragLeave={() => setDropTargetId(null)}
                            onDrop={(e) => handleLayerDrop(e, layer.id)}
                            onClick={() => setSelectedLayerId(layer.id)}
                            className={`p-2 rounded-md hover:bg-neutral-800 cursor-pointer flex items-center gap-2 relative ${selectedLayerId === layer.id ? 'bg-neutral-700' : ''} ${draggedLayerId === layer.id ? 'opacity-50' : ''}`}
                        >
                            {dropTargetId === layer.id && <div className="absolute top-0 left-0 right-0 h-0.5 bg-yellow-400" />}
                            <div className="w-10 h-10 bg-black/20 rounded-sm flex items-center justify-center flex-shrink-0">
                                {layer.type === 'image' && <Icon name="scene" className="w-5 h-5 text-neutral-500" />}
                                {layer.type === 'text' && <span className="text-lg font-bold text-neutral-500">T</span>}
                                {layer.type === 'drawing' && <Icon name="pen-tool" className="w-5 h-5 text-neutral-500" />}
                            </div>
                            <div className="flex-1 text-xs text-neutral-300 truncate">
                                {isRenaming ? (
                                    <input
                                        type="text"
                                        value={renamingText}
                                        onChange={(e) => setRenamingText(e.target.value)}
                                        onBlur={handleRenameSubmit}
                                        onKeyDown={(e) => e.key === 'Enter' && handleRenameSubmit()}
                                        className="w-full bg-neutral-900 text-xs p-0 border-0 focus:ring-1 focus:ring-yellow-400"
                                        autoFocus
                                    />
                                ) : (
                                    <span onDoubleClick={() => { setRenamingLayerId(layer.id); setRenamingText(layer.name); }}>{layer.name}</span>
                                )}
                            </div>
                            <button onClick={(e) => { e.stopPropagation(); updateLayer(layer.id, { isVisible: !layer.isVisible }) }} className="p-1 text-neutral-400 hover:text-white">{layer.isVisible ? '👁' : '─'}</button>
                            <button onClick={(e) => { e.stopPropagation(); handleDuplicateLayer(layer.id); }} title="Duplicate Layer" className="p-1 text-neutral-400 hover:text-white"><Icon name="copy" className="w-4 h-4"/></button>
                            <button onClick={(e) => { e.stopPropagation(); updateActivePage(page => ({ ...page, layers: page.layers.filter(l => l.id !== layer.id) })); if (selectedLayerId === layer.id) setSelectedLayerId(null); }} title="Delete Layer" className="p-1 text-neutral-400 hover:text-red-400"><Icon name="trash" className="w-4 h-4"/></button>
                        </div>
                        );
                    })}
                </div>
                {selectedLayer && selectedLayer.type !== 'drawing' && (
                    <div className="flex-shrink-0 p-4 border-t border-neutral-800"> <h3 className="font-semibold mb-3">Properties</h3>
                        <div className="space-y-3">
                             <div>
                                <label className="text-xs text-neutral-400">Opacity ({Math.round((selectedLayer.opacity ?? 1) * 100)}%)</label>
                                <input type="range" min="0" max="1" step="0.01" value={selectedLayer.opacity ?? 1} onChange={e => updateLayer(selectedLayer.id, { opacity: parseFloat(e.target.value) })} className="w-full mt-1"/>
                            </div>
                            {selectedLayer.type === 'text' && ( <> <div> <label className="text-xs text-neutral-400">Text</label> <textarea value={selectedLayer.text} onChange={e => updateLayer(selectedLayer.id, { text: e.target.value })} className="w-full p-1 bg-neutral-800 rounded-md text-sm mt-1 h-20 resize-none"/> </div> <div className="flex gap-2"> <div> <label className="text-xs text-neutral-400">Size</label> <input type="number" value={selectedLayer.fontSize} onChange={e => updateLayer(selectedLayer.id, { fontSize: parseInt(e.target.value) || 12 })} className="w-full p-1 bg-neutral-800 rounded-md text-sm mt-1"/> </div> <div> <label className="text-xs text-neutral-400">Color</label> <input type="color" value={selectedLayer.color} onChange={e => updateLayer(selectedLayer.id, { color: e.target.value })} className="w-full p-1 bg-neutral-800 rounded-md text-sm mt-1"/> </div> </div> </> )}
                            {selectedLayer.type === 'image' && ( <> <div> <label className="text-xs text-neutral-400">Rotation ({selectedLayer.rotation}&deg;)</label> <input type="range" min="0" max="360" value={selectedLayer.rotation} onChange={e => updateLayer(selectedLayer.id, { rotation: parseInt(e.target.value) })} className="w-full mt-1"/> </div> <button onClick={() => { setEditorMode('edit'); setActiveLayerId(selectedLayer.id); }} className="w-full flex items-center justify-center gap-2 px-3 py-1.5 text-sm rounded-md bg-neutral-700 hover:bg-neutral-600"> <Icon name="pencil" className="w-4 h-4" /> Edit This Layer </button> </> )}
                        </div>
                    </div>
                )}
            </>
        )}
      </div>
    </div>
  );
};
