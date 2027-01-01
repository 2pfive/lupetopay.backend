for dir in services/*/; do
  if [ -f "$dir/package.json" ]; then
    echo "Installation de cross-env dans $dir"
    (cd "$dir" && npm install --save-dev cross-env)
  fi
done