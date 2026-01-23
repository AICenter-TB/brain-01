/**
 * sanitize.ts - Utilitário centralizado de sanitização XSS
 * 
 * REGRA DE SEGURANÇA: Toda renderização de HTML dinâmico no frontend
 * DEVE passar por este utilitário para prevenir ataques XSS.
 * 
 * Utiliza DOMPurify conforme especificado no System Prompt.
 */

import DOMPurify from 'dompurify';

/**
 * Configuração padrão do DOMPurify
 * - Permite tags HTML básicas de formatação
 * - Remove scripts, eventos e elementos perigosos
 * - Preserva links com target="_blank" seguro
 */
const defaultConfig = {
  ALLOWED_TAGS: [
    'a', 'b', 'i', 'u', 'em', 'strong', 'code', 'pre', 'br', 'hr',
    'p', 'div', 'span', 'ul', 'ol', 'li', 'table', 'thead', 'tbody',
    'tr', 'th', 'td', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'img', 'figure', 'figcaption', 'mark', 'small', 'sub', 'sup'
  ],
  ALLOWED_ATTR: [
    'href', 'src', 'alt', 'title', 'class', 'id', 'target', 'rel',
    'style', 'width', 'height', 'colspan', 'rowspan'
  ],
  // Força rel="noopener noreferrer" em links externos
  ADD_ATTR: ['target'],
  // Remove URLs perigosas (javascript:, data:, etc.)
  ALLOW_DATA_ATTR: false,
};

/**
 * Sanitiza uma string HTML para renderização segura
 * 
 * @param dirtyHtml - HTML potencialmente malicioso
 * @returns HTML sanitizado seguro para renderização
 * 
 * @example
 * // Uso básico
 * const safeHtml = sanitizeHtml('<script>alert("xss")</script><b>Texto</b>');
 * // Resultado: '<b>Texto</b>'
 */
export function sanitizeHtml(dirtyHtml: string): string {
  if (!dirtyHtml || typeof dirtyHtml !== 'string') {
    return '';
  }
  
  // Hook para adicionar rel="noopener noreferrer" em links com target="_blank"
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A' && node.getAttribute('target') === '_blank') {
      node.setAttribute('rel', 'noopener noreferrer');
    }
  });
  
  const cleanHtml = DOMPurify.sanitize(dirtyHtml, defaultConfig);
  
  // Remove o hook após uso para evitar efeitos colaterais
  DOMPurify.removeHook('afterSanitizeAttributes');
  
  return cleanHtml;
}

/**
 * Sanitiza texto para uso em atributos HTML
 * Remove todas as tags, mantendo apenas texto puro
 * 
 * @param dirtyText - Texto potencialmente malicioso
 * @returns Texto puro sem HTML
 */
export function sanitizeText(dirtyText: string): string {
  if (!dirtyText || typeof dirtyText !== 'string') {
    return '';
  }
  
  return DOMPurify.sanitize(dirtyText, { ALLOWED_TAGS: [], ALLOWED_ATTR: [] });
}

/**
 * Sanitiza HTML permitindo apenas formatação inline básica
 * Útil para campos de texto com formatação simples
 * 
 * @param dirtyHtml - HTML potencialmente malicioso
 * @returns HTML sanitizado apenas com tags inline
 */
export function sanitizeInlineHtml(dirtyHtml: string): string {
  if (!dirtyHtml || typeof dirtyHtml !== 'string') {
    return '';
  }
  
  return DOMPurify.sanitize(dirtyHtml, {
    ALLOWED_TAGS: ['b', 'i', 'u', 'em', 'strong', 'code', 'a', 'br', 'span', 'mark'],
    ALLOWED_ATTR: ['href', 'target', 'rel', 'class'],
  });
}

/**
 * Verifica se uma string contém HTML potencialmente perigoso
 * Útil para validação antes de processar
 * 
 * @param text - Texto a ser verificado
 * @returns true se contém HTML perigoso
 */
export function containsDangerousHtml(text: string): boolean {
  if (!text || typeof text !== 'string') {
    return false;
  }
  
  const sanitized = sanitizeHtml(text);
  return sanitized !== text;
}

/**
 * Sanitiza um objeto recursivamente
 * Útil para sanitizar payloads de API antes de renderização
 * 
 * @param obj - Objeto com valores potencialmente maliciosos
 * @returns Objeto com todos os valores string sanitizados
 */
export function sanitizeObject<T extends Record<string, unknown>>(obj: T): T {
  if (!obj || typeof obj !== 'object') {
    return obj;
  }
  
  const sanitized = { ...obj } as T;
  
  for (const key in sanitized) {
    const value = sanitized[key];
    
    if (typeof value === 'string') {
      (sanitized as Record<string, unknown>)[key] = sanitizeText(value);
    } else if (Array.isArray(value)) {
      (sanitized as Record<string, unknown>)[key] = value.map((item) =>
        typeof item === 'string' 
          ? sanitizeText(item) 
          : typeof item === 'object' && item !== null
            ? sanitizeObject(item as Record<string, unknown>)
            : item
      );
    } else if (typeof value === 'object' && value !== null) {
      (sanitized as Record<string, unknown>)[key] = sanitizeObject(value as Record<string, unknown>);
    }
  }
  
  return sanitized;
}

export default {
  sanitizeHtml,
  sanitizeText,
  sanitizeInlineHtml,
  containsDangerousHtml,
  sanitizeObject,
};
