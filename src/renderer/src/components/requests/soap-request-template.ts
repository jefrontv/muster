// Starting point for a SOAP 1.1 request: POST, XML content type and an empty envelope.
import type { HttpMethod, RequestBody, RequestHeader } from '../../../../shared/requests-types'

export type SoapRequestStarter = {
  method: HttpMethod
  headers: RequestHeader[]
  body: RequestBody
}

const SOAP_ENVELOPE = [
  '<?xml version="1.0" encoding="utf-8"?>',
  '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">',
  '  <soap:Header/>',
  '  <soap:Body>',
  '  </soap:Body>',
  '</soap:Envelope>'
].join('\n')

/** The draft switched to the SOAP starter; its own headers stay unless the starter sets them. */
export function applySoapStarter<T extends SoapRequestStarter>(draft: T): T {
  const starter = soapRequestStarter()
  const replaced = new Set(starter.headers.map((header) => header.name.toLowerCase()))
  return {
    ...draft,
    method: starter.method,
    headers: [
      ...draft.headers.filter((header) => !replaced.has(header.name.toLowerCase())),
      ...starter.headers
    ],
    body: starter.body
  }
}

export function soapRequestStarter(): SoapRequestStarter {
  return {
    method: 'POST',
    headers: [
      { name: 'Content-Type', value: 'text/xml; charset=utf-8', enabled: true },
      { name: 'SOAPAction', value: '', enabled: true }
    ],
    body: { kind: 'raw', contentType: 'text/xml', text: SOAP_ENVELOPE }
  }
}
