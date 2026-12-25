FROM sonarqube:26.12.0.136340-community
# L'analyseur Rust officiel n'est pas livré dans l'image : il vient du dépôt de SonarSource, empreinte vérifiée.
ADD --chown=1000:0 --checksum=sha256:2a90db3515e4a168d59d40b13af49d2a7969c57cceb4a0c69423406ea9bd8e75 \
    https://repo1.maven.org/maven2/org/sonarsource/rust/sonar-rust-plugin/1.8.1.3395/sonar-rust-plugin-1.8.1.3395.jar \
    /opt/sonarqube/extensions/plugins/
USER 1000
