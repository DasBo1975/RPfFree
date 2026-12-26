# Option für einen vorhandenen HTTPS-Reverse-Proxy

Nur auf demselben Rechner, nach erfolgreicher lokaler Ersteinrichtung mit Passwort. Vor der Freigabe den richtigen DNS-Namen, eine vollständige Zertifikatskette und den Schutz des privaten Schlüssels prüfen. Bei privater CA den Endgeräten nur die geprüfte CA bereitstellen. Keine Zertifikatswarnungen übergehen. Keine pauschale Internetfreigabe. Ein Container benötigt keinen Zugriff auf den Hypervisor.

Beispiel für den Standort / in einem bereits abgesicherten Nginx-HTTPS-Server. Netzfreigaben explizit vor dem deny eintragen. Im Beispiel ist absichtlich jeder externe Zugriff gesperrt.

~~~nginx
location / {
    # allow FREIGEGEBENES_NETZ;
    deny all;
    access_log off;
    client_max_body_size 64m;
    proxy_pass http://127.0.0.1:8200;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-Proto https;
    proxy_set_header Connection "";
    proxy_buffering off;
    proxy_request_buffering off;
    proxy_cache off;
    proxy_max_temp_file_size 0;
    proxy_read_timeout 1250s;
}
~~~

Das Beispiel installiert und ändert keinen Proxy. Weiterleitungsheader am vertrauenswürdigen Eingang überschreiben. Schutz gegen fremde Hostnamen, Zugriff von außen, temporäre Upload-Dateien, Fehlerprotokolle, Speicherabbilder und Sicherungen vor Verarbeitung persönlicher Inhalte gesondert beurteilen. Einen Proxy auf einem anderen Rechner nur mit gesichertem Transport zum Loopbackdienst verwenden.
