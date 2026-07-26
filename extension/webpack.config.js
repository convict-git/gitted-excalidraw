const path = require("path");
const webpack = require("webpack");
const CopyPlugin = require("copy-webpack-plugin");
const MiniCssExtractPlugin = require("mini-css-extract-plugin");

module.exports = (_env, argv) => {
  const isProd = argv.mode === "production";

  return {
    mode: isProd ? "production" : "development",
    devtool: isProd ? false : "inline-source-map",
    entry: {
      content: path.resolve(__dirname, "src/content/main.tsx"),
      bridge: path.resolve(__dirname, "src/injected/bridge.ts"),
    },
    output: {
      path: path.resolve(__dirname, "dist"),
      filename: "[name].js",
      clean: true,
    },
    resolve: {
      extensions: [".ts", ".tsx", ".js"],
      fallback: {
        buffer: require.resolve("buffer/"),
      },
    },
    module: {
      rules: [
        {
          test: /\.tsx?$/,
          use: {
            loader: "ts-loader",
            options: {
              transpileOnly: !isProd,
              compilerOptions: {
                noEmit: false,
              },
            },
          },
          exclude: [/node_modules/, /\.test\.tsx?$/, /[\\/]test[\\/]/],
        },
        {
          test: /\.css$/,
          use: [MiniCssExtractPlugin.loader, "css-loader"],
        },
      ],
    },
    plugins: [
      new webpack.ProvidePlugin({
        Buffer: ["buffer", "Buffer"],
      }),
      new MiniCssExtractPlugin({ filename: "[name].css" }),
      new CopyPlugin({
        patterns: [
          {
            from: "public",
            to: ".",
            globOptions: { ignore: ["**/manifest.json"] },
          },
          { from: "public/manifest.json", to: "manifest.json" },
        ],
      }),
    ],
    optimization: {
      splitChunks: false,
    },
    performance: {
      hints: false,
    },
  };
};
