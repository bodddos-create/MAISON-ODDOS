# Centre de sécurité — première version

Ce module ajoute une page direction, des vérifications DNS à la demande et une analyse indicative des extraits de messages, exécutée dans le navigateur. Les deux en-têtes HTTP ajoutés sont compatibles avec les intégrations embarquées (aucune restriction de cadrage).

## Configuration et validation
- SECURITY_MAIL_DOMAINS : domaines de messagerie, séparés par des virgules. Valeurs initiales : oddos.eu et reception.oddos.eu. Faire confirmer l'inventaire avant déploiement.
- SECURITY_DKIM_SELECTORS : sélecteurs DNS confirmés par les hébergeurs, séparés par virgules. Un sélecteur peut être sans objet pour certains domaines ; contrôler d'après la configuration du fournisseur.
- Exécuter node --test tests/security.test.mjs puis npm ci et npm run build.
- En préproduction, tester la page sans session, avec une session d'équipe et avec une session direction. Vérifier également réservations, confirmation par e-mail, webhooks et pointage.
- Les contrôles DNS ne changent aucun enregistrement. Ne pas modifier SPF/DKIM/DMARC avant inventaire des expéditeurs autorisés et observation des rapports DMARC.
- La double authentification affichée concerne le compte connecté ; l'imposer après inscription et validation des comptes direction, avec procédure de récupération.

## Prochaines étapes
Connecter les API administratives des véritables hébergeurs e-mail avec permissions minimales (journaux/événements). Vérifier l'authentification des envois Resend. Mettre en place les alertes et la quarantaine native chez les fournisseurs, sans recopier les messages par défaut. Prévoir un canal d'alerte indépendant de la messagerie surveillée. Ajouter un journal d'événements à rétention limitée, contrôlé par les rôles, puis activer une surveillance planifiée. Tester les règles de pare-feu en observation avant tout blocage. Vérifier les sauvegardes et procédures de restauration. 
