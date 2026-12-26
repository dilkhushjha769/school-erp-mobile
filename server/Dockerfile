FROM rust:1-slim AS build
WORKDIR /app
COPY . .
RUN cargo build --release --locked

FROM debian:stable-slim
COPY --from=build /app/target/release/school-api /usr/local/bin/
USER nobody
EXPOSE 8080
CMD ["school-api"]
